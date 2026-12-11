<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import PageShell from '../components/PageShell.vue';
import ChessBoard from '../chess/ChessBoard.vue';
import { ChessPosition, type PlayedMove } from '../chess/position';
import { formatMoveList } from '../chess/move-list';
import { CHESS_THEMES, type ChessTheme } from '../board/themes';
import { LAB_MODES, type LabMode } from './board-lab';

/** Служебный экран вехи M1: проверить доску, ввод ходов, превращение и русскую запись. */
const mode = shallowRef<LabMode>(LAB_MODES[0]!);
const position = shallowRef(ChessPosition.fromFen(mode.value.fen));
const moves = ref<string[]>([]);
const theme = ref<ChessTheme>('wood');
const showHint = ref(false);
const showSolution = ref(false);

const firstToMove = computed(() => ChessPosition.fromFen(mode.value.fen).turn());
const moveList = computed(() => formatMoveList(moves.value, firstToMove.value, 1));

const verdict = computed<'solved' | 'wrong' | null>(() => {
  const answer = mode.value.answer;
  if (!answer || moves.value.length === 0) return null;
  return moves.value[0] === answer ? 'solved' : 'wrong';
});

const status = computed(() => {
  const p = position.value;
  if (p.isCheckmate()) return 'Мат';
  if (p.isStalemate()) return 'Пат';
  if (p.isDraw()) return 'Ничья';
  if (p.isCheck()) return 'Шах';
  return p.turn() === 'w' ? 'Ход белых' : 'Ход чёрных';
});

const interactive = computed(() => verdict.value === null && !position.value.isCheckmate());

function pick(m: LabMode): void {
  mode.value = m;
  reset();
}

function reset(): void {
  position.value = ChessPosition.fromFen(mode.value.fen);
  moves.value = [];
  showHint.value = false;
  showSolution.value = false;
}

function onPlayed(move: PlayedMove): void {
  position.value = move.position;
  moves.value = [...moves.value, move.ru];
}
</script>

<template>
  <PageShell title="Доска">
    <div class="tabs" role="group" aria-label="Режим">
      <button
        v-for="m in LAB_MODES"
        :key="m.id"
        type="button"
        class="tab-btn"
        :aria-pressed="m.id === mode.id"
        @click="pick(m)"
      >
        {{ m.tab }}
      </button>
    </div>

    <div class="layout">
      <div class="board-col">
        <ChessBoard
          :position="position"
          :theme="theme"
          :interactive="interactive"
          label="Шахматная доска"
          @played="onPlayed"
        />
      </div>

      <div class="side">
        <div class="card">
          <div class="counter">{{ status }}</div>
          <h2 class="task">{{ mode.task }}</h2>
          <div v-if="mode.theme" class="muted">Тема: {{ mode.theme }}</div>
          <div v-if="moveList" class="moves" data-testid="moves">{{ moveList }}</div>
        </div>

        <div v-if="verdict === 'solved'" class="note note--green" role="status">
          <div class="note__head">Верно</div>
          <div class="note__text">{{ mode.solution }}</div>
        </div>
        <div v-else-if="verdict === 'wrong'" class="note note--coral" role="status">
          <div class="note__head">Не то</div>
          <div class="note__text">Ход {{ moves[0] }} не решает задачу. Попробуйте ещё раз.</div>
        </div>

        <div v-if="showHint && mode.hint" class="note note--yellow">
          <div class="note__head">Подсказка</div>
          <div class="note__text">{{ mode.hint }}</div>
        </div>
        <div v-if="showSolution && mode.solution && verdict !== 'solved'" class="note note--green">
          <div class="note__head">Решение</div>
          <div class="note__text">{{ mode.solution }}</div>
        </div>

        <div class="actions">
          <button v-if="mode.hint" type="button" class="btn btn--yellow" @click="showHint = !showHint">Подсказка</button>
          <button v-if="mode.solution" type="button" class="btn btn--white" @click="showSolution = !showSolution">Решение</button>
          <button type="button" class="btn btn--green" @click="reset">Сначала</button>
        </div>

        <div class="themes" role="group" aria-label="Тема доски">
          <span class="muted">Тема доски:</span>
          <button
            v-for="t in CHESS_THEMES"
            :key="t.id"
            type="button"
            class="theme-btn"
            :aria-pressed="t.id === theme"
            @click="theme = t.id"
          >
            {{ t.label }}
          </button>
        </div>
      </div>
    </div>
  </PageShell>
</template>

<style scoped>
/* Раскладка и карточки — из design/screens/Puzzle.dc.html */
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tab-btn {
  min-height: 48px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--r-button);
  background: var(--c-card);
  color: var(--c-ink);
  font-weight: 900;
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
  cursor: pointer;
}

.tab-btn[aria-pressed='true'] {
  background: var(--c-purple);
  color: var(--c-purple-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-purple-edge);
}

.layout {
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
  align-items: flex-start;
}

.board-col {
  flex: 1 1 380px;
  min-width: 0;
  max-width: 540px;
  padding-bottom: 8px;
}

.side {
  flex: 1 1 320px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 26px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.counter {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--r-tag);
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.task {
  margin: 0;
  font-size: 30px;
  line-height: 1.15;
}

.muted {
  font-size: 16px;
  color: var(--c-ink-2);
}

.moves {
  font-size: 18px;
  font-weight: 900;
}

.note {
  padding: 16px 20px;
  border: var(--line) solid;
  border-radius: 20px;
}

.note__head {
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.note__text {
  font-size: 18px;
}

.note--green {
  border-color: var(--c-green);
  background: var(--c-green-soft-2);
}

.note--green .note__head {
  color: var(--c-green-deep);
}

.note--yellow {
  border-color: var(--c-yellow);
  background: var(--c-yellow-soft-2);
}

.note--yellow .note__head {
  color: var(--c-yellow-soft-ink);
}

.note--coral {
  border-color: var(--c-coral-soft-line);
  background: var(--c-coral-soft);
}

.note--coral .note__head {
  color: var(--c-coral-edge);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: 6px;
}

.actions .btn {
  padding: 0 22px;
}

.themes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.theme-btn {
  min-height: var(--tap);
  padding: 0 14px;
  border: 0;
  border-radius: var(--r-menu);
  background: transparent;
  color: var(--c-ink-2);
  font-weight: 800;
  cursor: pointer;
}

.theme-btn[aria-pressed='true'] {
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
}
</style>
