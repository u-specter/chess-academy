<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import BoardGrid from '../board/BoardGrid.vue';
import type { BoardMove, Mark, Orientation, Square } from '../board/types';
import type { ChessTheme } from '../board/themes';
import { settings } from '../lib/settings';
import { playSound } from '../lib/sound';
import ChessPiece from './ChessPiece.vue';
import PromotionDialog from './PromotionDialog.vue';
import type { ChessPosition, PlayedMove, PromotionPiece } from './position';

/** Шахматная доска: правила — chess.js, превращение — свой диалог, шах подсвечен как «под ударом». */
const props = withDefaults(
  defineProps<{
    position: ChessPosition;
    label: string;
    /** Не задана — тема из настроек. */
    theme?: ChessTheme;
    orientation?: Orientation;
    marks?: Partial<Record<Square, Mark>>;
    interactive?: boolean;
  }>(),
  { theme: undefined, orientation: 'white', marks: () => ({}), interactive: true },
);

const emit = defineEmits<{ played: [move: PlayedMove] }>();

const pending = ref<BoardMove | null>(null);
const board = ref<InstanceType<typeof BoardGrid> | null>(null);

const pieces = computed(() => props.position.pieces());
const boardTheme = computed(() => props.theme ?? settings.value.boardTheme);

// Звук — только когда новая позиция получилась одним ходом: ход ученика или ответ соперника.
watch(
  () => props.position,
  (next, prev) => {
    const change = prev.stepTo(next);
    if (change) playSound(change);
  },
);

// Новая позиция или доска стала неактивной (решение, ответ соперника) — снять выбор фигуры.
watch(
  () => [props.position, props.interactive] as const,
  () => {
    pending.value = null;
    board.value?.clearSelection();
  },
);

const allMarks = computed<Partial<Record<Square, Mark>>>(() => {
  const king = props.position.checkedKing();
  return king ? { ...props.marks, [king]: 'hit' } : props.marks;
});

function targetsOf(from: Square): Square[] {
  return props.position.targets(from);
}

function onMove(move: BoardMove): void {
  if (props.position.isPromotion(move.from, move.to)) {
    pending.value = move;
    return;
  }
  const played = props.position.play(move.from, move.to);
  if (played) emit('played', played);
}

function onPromote(piece: PromotionPiece): void {
  const move = pending.value;
  pending.value = null;
  if (!move) return;
  const played = props.position.play(move.from, move.to, piece);
  if (played) emit('played', played);
}

function onCancelPromotion(): void {
  pending.value = null;
  board.value?.clearSelection();
}
</script>

<template>
  <BoardGrid
    ref="board"
    :n="8"
    :pieces="pieces"
    :label="label"
    :theme="boardTheme"
    :orientation="orientation"
    :marks="allMarks"
    :interactive="interactive"
    :targets-of="targetsOf"
    @move="onMove"
  >
    <template #piece="{ code }">
      <ChessPiece :code="code" />
    </template>
  </BoardGrid>
  <PromotionDialog
    v-if="pending"
    :color="position.turn()"
    @pick="onPromote"
    @cancel="onCancelPromotion"
  />
</template>
