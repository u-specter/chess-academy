<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
import ChessBoard from '../chess/ChessBoard.vue';
import DraughtsBoard from '../draughts/ui/DraughtsBoard.vue';
import type { Mark } from '../board/types';
import { motifName } from '../puzzles/motifs';
import { hintSquare, nextMoveSquares } from '../puzzles/runner';
import type { GameId } from '../puzzles/types';
import PuzzlePanel from './puzzles/PuzzlePanel.vue';
import { usePuzzleSession } from './puzzles/usePuzzleSession';

/** Экран «Задачи»: серия из реванша и новых задач по выбранной игре. Разметка — design/screens/Puzzle.dc.html. */
const GAMES: readonly { id: GameId; label: string; board: string }[] = [
  { id: 'chess', label: 'Шахматы', board: 'Шахматная доска с позицией задачи' },
  { id: 'russian', label: 'Русские шашки', board: 'Доска 8 на 8 с позицией задачи' },
  { id: 'international', label: 'Международные', board: 'Доска 10 на 10 с позицией задачи' },
];

const s = usePuzzleSession();
const { game, status, error, saveError, queue, index, item, run, hintLevel, wrongText, ruleMessage, replying, recorded, results, finished, busy, motifs } = s;

const route = useRoute();
const router = useRouter();

/** Пришли из урока («К задачам по теме»): ?game=russian&motif=must-capture. */
function fromQuery(): { game: GameId; motifs: string[] } {
  const q = route.query;
  const g = typeof q.game === 'string' ? GAMES.find((x) => x.id === q.game)?.id : undefined;
  const m = typeof q.motif === 'string' ? q.motif.split(',').filter(Boolean) : [];
  return { game: g ?? 'chess', motifs: m };
}

/**
 * Игра и подборка живут в адресе: вкладка «Задачи» снизу, «назад» в браузере и переход из урока
 * меняют адрес — серия собирается заново. Без ?game — шахматы.
 */
watch(
  () => [route.query.game, route.query.motif] as const,
  () => {
    // Уходим с экрана — адрес уже другой, серию не пересобираем.
    if (route.name !== 'puzzles') return;
    const q = fromQuery();
    void s.select(q.game, q.motifs);
  },
  { immediate: true },
);

/** Вкладка игры или «Все задачи» — обычная серия этой игры, без подборки. */
function selectGame(id: GameId): void {
  const sameUrl = route.query.game === id && route.query.motif === undefined;
  // Адрес тот же (повторное нажатие) — наблюдатель не сработает, собираем серию сами.
  if (sameUrl) void s.select(id);
  else void router.replace({ path: '/puzzles', query: { game: id } });
}

const topicText = computed(() => motifs.value.map(motifName).join(', '));

const boardLabel = computed(() => GAMES.find((g) => g.id === game.value)?.board ?? '');
const orientation = computed(() => (run.value?.side === 'b' ? 'black' : 'white'));

const counter = computed(() => {
  const n = `Задача ${index.value + 1} из ${queue.value.length}`;
  return item.value?.context === 'revanche' ? `Реванш · ${n}` : n;
});

/** Подсказка 2 — обвести фигуру; решение — показать ход ученика. */
const marks = computed<Partial<Record<string, Mark>>>(() => {
  const r = run.value;
  if (!r) return {};
  if (hintLevel.value === 3) return Object.fromEntries(nextMoveSquares(r).map((sq) => [sq, 'go' as const]));
  const from = hintLevel.value === 2 ? hintSquare(r) : null;
  return from ? { [from]: 'go' } : {};
});

// Серия закончилась или началась новая — фокус на итог или на условие, чтобы он не терялся на <body>.
const summaryEl = ref<HTMLElement | null>(null);
// Фокус переводим, только когда исчезает элемент, на котором он был (итог серии → новая серия).
// При переключении вкладки игры фокус остаётся на вкладке.
let fromSummary = false;
watch(status, async (now, before) => {
  if (before === 'finished') fromSummary = true;
  await nextTick();
  if (now === 'finished') summaryEl.value?.focus();
  else if (now === 'ready' && fromSummary) {
    fromSummary = false;
    document.querySelector<HTMLElement>('[data-testid="task"]')?.focus({ preventScroll: true });
  }
});

const interactive = computed(() => !finished.value && !replying.value);

const summary = computed(() => {
  const clean = results.value.filter((o) => o === 'clean').length;
  const failed = results.value.filter((o) => o === 'failed').length;
  return { clean, failed, total: results.value.length };
});
</script>

<template>
  <PageShell title="Задачи дня">
    <template #actions>
      <div class="tabs" role="group" aria-label="Игра">
        <button
          v-for="g in GAMES"
          :key="g.id"
          type="button"
          class="tab-btn"
          :aria-pressed="g.id === game"
          @click="selectGame(g.id)"
        >
          {{ g.label }}
        </button>
      </div>
    </template>

    <div v-if="motifs.length" class="topic" data-testid="topic-filter">
      <span>Подборка по теме: <strong>{{ topicText }}</strong></span>
      <button type="button" class="btn btn--white topic__all" @click="selectGame(game)">Все задачи</button>
    </div>

    <p v-if="status === 'loading'" class="muted" role="status">Загружаем задачи…</p>

    <EmptyState v-else-if="status === 'error'" title="Задачи не открылись" :text="error" />

    <EmptyState
      v-else-if="status === 'empty'"
      :title="motifs.length ? 'Задачи по этой теме закончились' : 'Задачи этой игры закончились'"
      :text="
        motifs.length
          ? 'Новых задач этой темы в пакете нет: все решены или тема ещё не собрана. Нажмите «Все задачи» — там остальные темы игры.'
          : 'Все задачи пакета уже решены, а реванш на сегодня пуст. Новые задачи появятся со следующим пакетом.'
      "
    />

    <div v-else-if="status === 'finished'" ref="summaryEl" tabindex="-1" role="status" class="summary">
      <EmptyState
        title="Серия пройдена"
        :text="`Решено с первого раза: ${summary.clean} из ${summary.total}. В реванш ушло: ${summary.failed}.`"
      >
        <button type="button" class="btn btn--green again" @click="s.select(game, motifs)">Ещё задачи</button>
      </EmptyState>
    </div>

    <div v-else-if="run" class="layout">
      <div class="board-col">
        <ChessBoard
          v-if="run.game === 'chess'"
          :position="run.position"
          :orientation="orientation"
          :marks="marks"
          :interactive="interactive"
          :label="boardLabel"
          @played="s.onChessPlayed"
        />
        <DraughtsBoard
          v-else
          :position="run.position"
          :orientation="orientation"
          :marks="marks"
          :interactive="interactive"
          :label="boardLabel"
          @played="s.onDraughtsPlayed"
          @rejected="s.onRejected"
        />
      </div>

      <PuzzlePanel
        :run="run"
        :counter="counter"
        :revanche="item?.context === 'revanche'"
        :hint-level="hintLevel"
        :wrong-text="wrongText"
        :rule-message="ruleMessage"
        :replying="replying"
        :recorded="recorded"
        :finished="finished"
        :busy="busy"
        @hint="s.hint"
        @solution="s.showSolution"
        @next="s.next"
      />
    </div>
    <p v-if="status === 'ready' && error" class="error" role="alert">{{ error }}</p>
    <p v-if="saveError" class="error" role="alert" data-testid="save-error">{{ saveError }}</p>
  </PageShell>
</template>

<style scoped>
/* Вкладки игр и раскладка — из design/screens/Puzzle.dc.html */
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

.topic {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 12px 16px 16px;
  border-radius: var(--r-note);
  background: var(--c-purple-soft);
  color: var(--c-ink);
}

.topic__all {
  min-height: var(--tap);
  padding: 0 18px;
}

.muted {
  font-size: 16px;
  color: var(--c-ink-2);
}

.summary:focus {
  outline: none;
}

.again {
  margin-top: 16px;
}

.error {
  margin: 0;
  color: var(--c-coral-edge);
}
</style>
