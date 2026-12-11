import { computed, ref, shallowRef, type Ref } from 'vue';
import { ChessPosition, type PlayedMove } from '../../chess/position';
import { formatMoveList } from '../../chess/move-list';
import { applyMove, gameResult, legalMoves, moveToText, parseFen } from '../../draughts/index';
import type { IllegalReason, Move, Position } from '../../draughts/types';
import { reasonText } from '../../draughts/ui/reasons';
import type { LabMode } from './board-lab';

/** Сыгранный ход: как показать (официальная запись) и как сверять с ответом. */
interface Played {
  readonly shown: string;
  readonly check: string;
}

/** Состояние экрана «Доска» для текущего режима: позиция, ходы, вердикт, сообщения. */
export function useLab(mode: Ref<LabMode>) {
  const chess = shallowRef<ChessPosition | null>(null);
  const draughts = shallowRef<Position | null>(null);
  const played = ref<Played[]>([]);
  const message = ref('');

  function reset(): void {
    const m = mode.value;
    chess.value = m.game === 'chess' ? ChessPosition.fromFen(m.fen) : null;
    draughts.value = m.game === 'chess' ? null : parseFen(m.game, m.fen);
    played.value = [];
    message.value = '';
  }

  function onChessPlayed(move: PlayedMove): void {
    chess.value = move.position;
    played.value = [...played.value, { shown: move.ru, check: move.ru }];
    message.value = '';
  }

  function onDraughtsPlayed(move: Move): void {
    const pos = draughts.value;
    if (!pos) return;
    const shown = moveToText(pos.variant, move, 'official', legalMoves(pos));
    const check = moveToText(pos.variant, move, 'algebraic');
    draughts.value = applyMove(pos, move);
    played.value = [...played.value, { shown, check }];
    message.value = '';
  }

  function onRejected(reason: IllegalReason | 'ambiguous'): void {
    const pos = draughts.value;
    if (pos) message.value = reasonText(reason, pos.turn);
  }

  const wrongIndex = computed(() => {
    const answer = mode.value.answer;
    if (!answer) return -1;
    return played.value.findIndex((p, i) => p.check !== answer[i]);
  });

  const verdict = computed<'solved' | 'wrong' | null>(() => {
    const answer = mode.value.answer;
    if (!answer || played.value.length === 0) return null;
    if (wrongIndex.value >= 0) return 'wrong';
    return played.value.length >= answer.length ? 'solved' : null;
  });

  const wrongMove = computed(() => played.value[wrongIndex.value]?.shown ?? '');

  const moveList = computed(() => formatMoveList(played.value.map((p) => p.shown), firstToMove(mode.value), 1));

  const status = computed(() => {
    if (chess.value) return chessStatus(chess.value);
    if (draughts.value) return draughtsStatus(draughts.value);
    return '';
  });

  const finished = computed(() => verdict.value !== null || status.value.startsWith('Мат') || status.value.startsWith('Победа'));

  reset();
  return { chess, draughts, message, verdict, wrongMove, moveList, status, finished, reset, onChessPlayed, onDraughtsPlayed, onRejected };
}

function firstToMove(m: LabMode): 'w' | 'b' {
  return m.fen.startsWith('B') || / b /.test(m.fen) ? 'b' : 'w';
}

function chessStatus(p: ChessPosition): string {
  if (p.isCheckmate()) return 'Мат';
  if (p.isStalemate()) return 'Пат';
  if (p.isDraw()) return 'Ничья';
  if (p.isCheck()) return 'Шах';
  return p.turn() === 'w' ? 'Ход белых' : 'Ход чёрных';
}

function draughtsStatus(p: Position): string {
  const winner = gameResult(p);
  if (winner) return winner === 'white' ? 'Победа белых' : 'Победа чёрных';
  return p.turn === 'white' ? 'Ход белых' : 'Ход чёрных';
}
