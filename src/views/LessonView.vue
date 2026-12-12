<script setup lang="ts">
import { computed, nextTick, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import EmptyState from '../components/EmptyState.vue';
import ChessBoard from '../chess/ChessBoard.vue';
import DraughtsBoard from '../draughts/ui/DraughtsBoard.vue';
import { formatMoveList } from '../chess/move-list';
import { GAME_TITLE } from '../lessons/catalog';
import LessonSide from './lesson/LessonSide.vue';
import { useLessonSession } from './lesson/useLessonSession';

/**
 * Экран «Урок» — «фокус-режим» (07 П-4): без нижних вкладок, доска во всю ширину телефона,
 * под ней карточка шага, внизу липкий ряд «Назад / Дальше». Разметка — design/screens/Lesson.dc.html.
 */
const route = useRoute();
const s = useLessonSession();
const { status, error, saveError, entry, index, step, steps, run, board, marks, feedback, replying, showMove } = s;
const { solved, unlocked, stepSolved, isLast, lessonDone, completion, completedBefore, interactive } = s;

watch(
  () => route.params.id,
  (id) => {
    if (typeof id === 'string') void s.open(id);
  },
  { immediate: true },
);

const lesson = computed(() => entry.value?.lesson ?? null);
const game = computed(() => lesson.value?.game ?? 'chess');
const crumb = computed(() => {
  const topic = entry.value?.topic?.title;
  // Тема, совпадающая с названием урока, в крошке не повторяется.
  return [GAME_TITLE[game.value], topic === lesson.value?.title ? undefined : topic].filter(Boolean).join(' · ');
});
const counter = computed(() => `Шаг ${index.value + 1} из ${steps.value.length}`);
const orientation = computed(() => (run.value?.side === 'b' ? 'black' : 'white'));
const boardLabel = computed(() => {
  const size = game.value === 'international' ? '10 на 10' : '8 на 8';
  return game.value === 'chess' ? 'Шахматная доска с позицией шага' : `Доска ${size} с позицией шага`;
});

/** Сыгранные в шаге ходы: «1. Лb8+ Лd8 2. Лxd8#». */
const moves = computed(() => {
  const r = run.value;
  if (!r || r.shown.length === 0) return '';
  const number = r.start.game === 'chess' ? r.start.position.moveNumber() : 1;
  return formatMoveList(r.shown, r.side, number);
});

const hasMarks = computed(() => Object.keys(marks.value).length > 0);

/** «К задачам по теме»: пакет той же игры, только мотивы темы. */
const practiceLink = computed(() => {
  const practice = entry.value?.topic?.practice;
  const query: Record<string, string> = { game: game.value };
  if (practice?.motifs.length) query.motif = practice.motifs.join(',');
  return { path: '/puzzles', query };
});

function stepState(i: number): 'done' | 'now' | 'open' | 'locked' {
  if (i === index.value) return 'now';
  if (solved.value.has(i)) return 'done';
  return i <= unlocked.value ? 'open' : 'locked';
}

function stepAria(i: number): string {
  const title = steps.value[i]?.title ?? '';
  const state = { done: 'пройден', now: 'текущий', open: 'открыт', locked: 'закрыт — сначала пройдите предыдущие' }[stepState(i)];
  return `Шаг ${i + 1}: ${title} (${state})`;
}

/** «Ещё раз» и «Показать ход» исчезают после нажатия — фокус на заголовок шага, а не на body. */
async function afterNote(action: () => void): Promise<void> {
  action();
  await nextTick();
  focusTitle();
}

function focusTitle(): void {
  document.querySelector<HTMLElement>('[data-testid="step-title"]')?.focus({ preventScroll: true });
}

// Новый шаг — фокус на его заголовок, чтобы диктор прочёл шаг, а фокус не остался на нажатой кнопке.
watch(index, async () => {
  if (status.value !== 'ready') return;
  await nextTick();
  focusTitle();
  window.scrollTo({ top: 0 });
});
</script>

<template>
  <main class="lesson">
    <div class="head">
      <!-- Возврат и шаги в одну строку: на телефоне доска и текст шага поднимаются выше (П-4) -->
      <div class="top">
        <RouterLink :to="{ path: '/course', query: lesson ? { game: lesson.game } : {} }" class="back">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3 5 9l6 6" /></svg>
          Курс
        </RouterLink>
        <div v-if="status === 'ready'" class="steps" role="group" aria-label="Шаги урока">
          <button
            v-for="(st, i) in steps"
            :key="st.n"
            type="button"
            class="step-dot"
            :class="`step-dot--${stepState(i)}`"
            :aria-label="stepAria(i)"
            :aria-current="i === index ? 'step' : undefined"
            :disabled="stepState(i) === 'locked'"
            @click="s.goTo(i)"
          >
            {{ i + 1 }}
          </button>
        </div>
      </div>
      <div v-if="crumb" class="crumb">{{ crumb }}</div>
      <h1 class="h1">{{ lesson?.title ?? 'Урок' }}</h1>
    </div>

    <p v-if="status === 'loading'" class="muted" role="status">Открываем урок…</p>

    <EmptyState v-else-if="status === 'error'" title="Урок не открылся" :text="error">
      <RouterLink to="/course" class="btn btn--white to-course">К курсу</RouterLink>
    </EmptyState>

    <div v-else-if="step && board" class="layout" :class="`layout--${game}`">
      <div class="board-col">
        <ChessBoard
          v-if="board.game === 'chess'"
          :position="board.position"
          :orientation="orientation"
          :marks="marks"
          :interactive="interactive"
          :label="boardLabel"
          @played="s.onChessPlayed"
        />
        <DraughtsBoard
          v-else
          :position="board.position"
          :orientation="orientation"
          :marks="marks"
          :interactive="interactive"
          :label="boardLabel"
          @played="s.onDraughtsPlayed"
        />
        <div v-if="hasMarks" class="legend legend--wide">
          <span class="legend__item"><span aria-hidden="true" class="legend__go" />Ход</span>
          <span class="legend__item"><span aria-hidden="true" class="legend__hit" />Под ударом</span>
        </div>
      </div>

      <LessonSide
        :step="step"
        :counter="counter"
        :feedback="feedback"
        :replying="replying"
        :show-move="showMove"
        :is-last="isLast"
        :completion="completion"
        :completed-before="completedBefore"
        :sources="entry?.sources ?? []"
        :moves="moves"
        :ply="run?.line.length ?? 0"
        :draft="lesson?.status === 'draft'"
        :has-marks="hasMarks"
        @retry="afterNote(s.retry)"
        @reveal="afterNote(s.revealMove)"
      />
    </div>

    <p v-if="saveError" class="error" role="alert" data-testid="save-error">{{ saveError }}</p>

    <!-- Липкий ряд кнопок (П-4): всегда виден, над нижним краем телефона -->
    <div v-if="status === 'ready'" class="bar">
      <div class="bar__inner">
        <button type="button" class="btn btn--white" :disabled="index === 0" @click="s.back">Назад</button>
        <RouterLink
          v-if="isLast && stepSolved && lessonDone"
          :to="practiceLink"
          class="btn btn--yellow"
          data-testid="practice"
        >
          К задачам по теме
        </RouterLink>
        <button v-else type="button" class="btn btn--green" :disabled="!stepSolved || isLast" @click="s.next">
          Дальше
        </button>
      </div>
    </div>
  </main>
</template>

<style scoped>
.lesson {
  max-width: var(--page-max);
  margin: 0 auto;
  padding: 20px var(--page-pad) 0;
  padding-left: calc(var(--page-pad) + env(safe-area-inset-left));
  padding-right: calc(var(--page-pad) + env(safe-area-inset-right));
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.head {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.crumb {
  font-size: 15px;
  color: var(--c-ink-2);
}

/* Крошка «Курс» — кнопка возврата не меньше 44px (П-4) */
.back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap);
  padding: 0 14px 0 10px;
  border-radius: var(--r-menu);
  background: var(--c-card);
  color: var(--c-link);
  font-weight: 900;
  text-decoration: none;
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
}

.h1 {
  margin: 0;
  font-size: clamp(32px, 5vw, 44px);
  line-height: 1.1;
}

.steps {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: 4px;
}

/* Кружки шагов — Lesson.dc.html: 48px, грань 4px */
.step-dot {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 0;
  font-weight: 900;
  font-size: 18px;
  cursor: pointer;
}

.step-dot--done {
  background: var(--c-green);
  color: var(--c-green-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-green-edge);
}

.step-dot--now {
  background: var(--c-yellow);
  color: var(--c-yellow-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-yellow-edge);
}

.step-dot--open {
  background: var(--c-card);
  color: var(--c-ink-2);
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
}

.step-dot--locked {
  background: var(--c-locked);
  color: var(--c-locked-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-locked-edge);
  cursor: default;
}

/* Телефон: шапка урока не длиннее ~150px — кружки 44px, заголовок мельче, крошка скрыта (тема и так в заголовке) */
@media (max-width: 600px) {
  .lesson {
    padding-top: 12px;
    gap: 14px;
  }

  .steps {
    gap: 6px;
  }

  .step-dot {
    width: var(--tap);
    height: var(--tap);
    font-size: 17px;
  }

  .crumb {
    display: none;
  }

  .h1 {
    font-size: 22px;
  }
}

.layout {
  display: flex;
  flex-wrap: wrap;
  gap: 28px 32px;
  align-items: flex-start;
}

@media (max-width: 600px) {
  .layout {
    gap: 16px;
  }
}

.board-col {
  flex: 1 1 380px;
  min-width: 0;
  max-width: 540px;
  padding-bottom: 8px;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-top: 20px;
  font-size: 15px;
  color: var(--c-ink-2);
}

.legend__item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.legend__go {
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 4px solid var(--mark-go);
  border-radius: 3px;
}

.legend__hit {
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 3px solid var(--mark-hit-ring);
  background: var(--mark-hit-bg);
  border-radius: 3px;
}

/* Телефон: доска почти от края до края (П-4, П-9) — клетка 8×8 около 45px, 10×10 около 36px */
@media (max-width: 600px) {
  .board-col {
    flex-basis: 100%;
    max-width: none;
    margin-inline: calc(8px - var(--page-pad));
  }

  /* Легенда на телефоне — в карточке шага (П-4) */
  .legend--wide {
    display: none;
  }
}

/* Липкий ряд: фон страницы, рамка сверху, отступ под «чёлку» снизу */
.bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  margin: 0 calc(-1 * var(--page-pad) - env(safe-area-inset-right)) 0 calc(-1 * var(--page-pad) - env(safe-area-inset-left));
  padding: 12px calc(var(--page-pad) + env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom))
    calc(var(--page-pad) + env(safe-area-inset-left));
  background: var(--c-page);
  border-top: var(--line) solid var(--c-card-line);
}

.bar__inner {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.bar__inner .btn:disabled {
  opacity: 0.5;
  cursor: default;
  transform: none;
}

.muted {
  margin: 0;
  font-size: 16px;
  color: var(--c-ink-2);
}

.error {
  margin: 0;
  color: var(--c-coral-edge);
}

.to-course {
  margin-top: 16px;
}
</style>
