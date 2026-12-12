<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import EmptyState from '../components/EmptyState.vue';
import ChessBoard from '../chess/ChessBoard.vue';
import DraughtsBoard from '../draughts/ui/DraughtsBoard.vue';
import { GAME_TITLE } from '../lessons/catalog';
import { EXAM_PASS, EXAM_SIZE } from '../lessons/exam';
import { stageName } from '../lessons/structure';
import { plural } from '../lib/plural';
import { POINTS } from '../progress/points';
import { motifName } from '../puzzles/motifs';
import type { GameId } from '../puzzles/types';
import ExamSide from './exam/ExamSide.vue';
import { useExamSession } from './exam/useExamSession';

/**
 * Экзамен этапа — «фокус-режим», как урок. Макета экрана нет: он собран из карточек и заметок
 * Puzzle.dc.html, кружков шагов Lesson.dc.html и тёмного цвета экзамена из DESIGN.md.
 */
const route = useRoute();
const s = useExamSession();
const { phase, error, saveError, record, puzzles, index, run, results, wrongText, ruleMessage, replying, saving, answered, isLast } = s;

watch(
  () => route.params.id,
  (id) => {
    if (route.name === 'exam' && typeof id === 'string') void s.open(id);
  },
  { immediate: true },
);

const exam = computed(() => s.ref.value);
const game = computed<GameId>(() => exam.value?.game ?? 'chess');
const title = computed(() => (exam.value ? `Экзамен: ${stageName(exam.value.stage)}` : 'Экзамен'));
const crumb = computed(() => (exam.value ? `${GAME_TITLE[exam.value.game]} · круг ${exam.value.circle}` : ''));
const courseLink = computed(() => ({ path: '/course', query: { game: game.value } }));
const topicTitles = computed(() => s.topics.value.map((t) => t.title));

const BOARD_LABEL: Readonly<Record<GameId, string>> = {
  chess: 'Шахматная доска с позицией задачи',
  russian: 'Доска 8 на 8 с позицией задачи',
  international: 'Доска 10 на 10 с позицией задачи',
};
const orientation = computed(() => (run.value?.side === 'b' ? 'black' : 'white'));
const interactive = computed(() => phase.value === 'running' && !answered.value && !replying.value);
const outcome = computed(() => results.value[index.value] ?? null);
const counter = computed(() => `Экзамен · задача ${index.value + 1} из ${puzzles.value.length}`);

type DotState = 'clean' | 'failed' | 'now' | 'open';
function dotState(i: number): DotState {
  const r = results.value[i];
  if (r) return r === 'clean' ? 'clean' : 'failed';
  return i === index.value ? 'now' : 'open';
}
const DOT_TEXT: Readonly<Record<DotState, string>> = { clean: 'верно', failed: 'ошибка', now: 'сейчас', open: 'впереди' };

/** Темы ошибок открываются только в итогах: «вилка ×2, мат в 1 ход». */
const mistakes = computed(() => {
  const counts = new Map<string, number>();
  results.value.forEach((o, i) => {
    const p = puzzles.value[i];
    if (o === 'failed' && p) counts.set(p.motif, (counts.get(p.motif) ?? 0) + 1);
  });
  return [...counts].map(([motif, n]) => (n > 1 ? `${motifName(motif)} ×${n}` : motifName(motif))).join(', ');
});

const scoreText = (score: number, size: number): string => `${score} из ${size}`;
const pointsText = `+${POINTS.exam} ${plural(POINTS.exam, ['очко', 'очка', 'очков'])}`;

// Фокус: идёт экзамен — на условие задачи, любое другое состояние после загрузки — на его панель,
// чтобы экранный диктор прочитал, что произошло.
const mainEl = ref<HTMLElement | null>(null);
const resultEl = ref<HTMLElement | null>(null);
function focusTask(): void {
  mainEl.value?.querySelector<HTMLElement>('[data-testid="task"]')?.focus({ preventScroll: true });
}
watch(phase, async (now) => {
  await nextTick();
  if (now === 'running') focusTask();
  else if (now !== 'loading' && now !== 'intro') resultEl.value?.focus();
});
watch(index, async () => {
  await nextTick();
  window.scrollTo({ top: 0 });
  focusTask();
});

/** Второй клик двойного тапа (detail = 2) пропускаем, иначе он перелистнёт ещё одну задачу. */
function onNext(event: MouseEvent): void {
  if (event.detail <= 1) void s.next();
}
</script>

<template>
  <main ref="mainEl" class="exam">
    <div class="head">
      <div class="top">
        <RouterLink :to="courseLink" class="back">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 3 5 9l6 6" /></svg>
          Курс
        </RouterLink>
        <ol v-if="phase === 'running'" class="dots" aria-label="Задачи экзамена">
          <li
            v-for="(p, i) in puzzles"
            :key="p.id"
            class="dot"
            :class="`dot--${dotState(i)}`"
            :aria-current="i === index ? 'step' : undefined"
          >
            <span aria-hidden="true">{{ i + 1 }}</span>
            <span class="sr-only">Задача {{ i + 1 }}: {{ DOT_TEXT[dotState(i)] }}</span>
          </li>
        </ol>
      </div>
      <div v-if="crumb" class="crumb">{{ crumb }}</div>
      <h1 class="h1">{{ title }}</h1>
    </div>

    <p v-if="phase === 'loading'" class="muted" role="status">Собираем экзамен…</p>

    <div v-else-if="phase === 'error'" ref="resultEl" tabindex="-1" class="focus-box">
      <EmptyState title="Экзамен не открылся" :text="error">
        <RouterLink :to="courseLink" class="btn btn--white panel__btn">К курсу</RouterLink>
      </EmptyState>
    </div>

    <div v-else-if="phase === 'unavailable'" ref="resultEl" tabindex="-1" class="focus-box">
      <EmptyState
        title="Экзамен пока не собрать"
        :text="`Для тем этого этапа в пакетах меньше ${EXAM_SIZE} задач. Экзамен откроется, когда задачи будут собраны.`"
      >
        <RouterLink :to="courseLink" class="btn btn--white panel__btn">К курсу</RouterLink>
      </EmptyState>
    </div>

    <section v-else-if="phase === 'intro'" class="panel" data-testid="exam-intro" aria-labelledby="intro-title">
      <h2 id="intro-title" class="panel__title">{{ EXAM_SIZE }} задач по всем темам этапа</h2>
      <ul class="rules">
        <li>Задачи идут вперемешку, без подсказок и без названия темы.</li>
        <li>Сдан, если без ошибки решено {{ EXAM_PASS }} из {{ EXAM_SIZE }}. Ошибка — неверный ход; задача уходит в реванш.</li>
        <li>Не сдали или ушли посреди экзамена — пересдача завтра.</li>
        <li>Уроки этапа проходить не обязательно: экзамен можно сдать сразу, если темы уже знакомы.</li>
      </ul>
      <p class="topics"><strong>Темы:</strong> {{ topicTitles.join(' · ') }}</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="button" class="btn btn--green panel__btn" data-testid="exam-start" :disabled="saving" @click="s.start">Начать экзамен</button>
    </section>

    <section
      v-else-if="phase === 'passed' && record"
      ref="resultEl"
      tabindex="-1"
      class="panel panel--green"
      data-testid="exam-result"
      aria-labelledby="passed-title"
    >
      <h2 id="passed-title" class="panel__title">Экзамен сдан</h2>
      <p class="panel__text">Результат: {{ scoreText(record.score, record.size) }}. Этап засчитан.</p>
      <RouterLink :to="courseLink" class="btn btn--white panel__btn">К карте курса</RouterLink>
    </section>

    <section
      v-else-if="phase === 'retake' && record"
      ref="resultEl"
      tabindex="-1"
      class="panel panel--coral"
      data-testid="exam-result"
      aria-labelledby="retake-title"
    >
      <h2 id="retake-title" class="panel__title">Пересдача — завтра</h2>
      <p class="panel__text">
        Сегодня: {{ scoreText(record.score, record.size) }}, нужно {{ EXAM_PASS }}. Пока можно отыграть ошибки в «Задачах» — реванш
        вернёт их завтра.
      </p>
      <RouterLink :to="courseLink" class="btn btn--white panel__btn">К карте курса</RouterLink>
    </section>

    <section
      v-else-if="phase === 'finished' && record"
      ref="resultEl"
      tabindex="-1"
      class="panel"
      :class="record.passed ? 'panel--green' : 'panel--coral'"
      data-testid="exam-result"
      aria-labelledby="result-title"
    >
      <h2 id="result-title" class="panel__title">{{ record.passed ? 'Экзамен сдан!' : 'Экзамен не сдан' }}</h2>
      <p class="panel__text">
        Без ошибки: {{ scoreText(record.score, record.size) }}<template v-if="!record.passed">, нужно {{ EXAM_PASS }}</template>.
        <strong v-if="record.passed"> {{ pointsText }}</strong>
      </p>
      <p v-if="mistakes" class="panel__text" data-testid="exam-mistakes">В реванш ушли: {{ mistakes }}.</p>
      <p v-if="!record.passed" class="panel__text">Пересдача — завтра.</p>
      <RouterLink :to="courseLink" class="btn btn--white panel__btn">К карте курса</RouterLink>
    </section>

    <div v-else-if="phase === 'running' && run" class="layout">
      <div class="board-col">
        <ChessBoard
          v-if="run.game === 'chess'"
          :position="run.position"
          :orientation="orientation"
          :marks="{}"
          :interactive="interactive"
          :label="BOARD_LABEL[run.game]"
          @played="s.onChessPlayed"
        />
        <DraughtsBoard
          v-else
          :position="run.position"
          :orientation="orientation"
          :marks="{}"
          :interactive="interactive"
          :label="BOARD_LABEL[run.game]"
          @played="s.onDraughtsPlayed"
          @rejected="s.onRejected"
        />
      </div>
      <ExamSide
        :run="run"
        :counter="counter"
        :outcome="outcome"
        :wrong-text="wrongText"
        :rule-message="ruleMessage"
        :replying="replying"
      />
    </div>

    <p v-if="saveError" class="error" role="alert" data-testid="save-error">{{ saveError }}</p>

    <div v-if="phase === 'running'" class="bar">
      <div class="bar__inner">
        <button type="button" class="btn btn--green" :disabled="!answered || saving" data-testid="exam-next" @click="onNext">
          {{ isLast ? 'Итог экзамена' : 'Дальше' }}
        </button>
      </div>
    </div>
  </main>
</template>

<style scoped>
.exam {
  max-width: var(--page-max);
  margin: 0 auto;
  padding: 20px var(--page-pad) 32px;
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

/* Возврат — как в уроке: не меньше 44px (П-4) */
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

/* Кружки задач — как кружки шагов урока (Lesson.dc.html), но не кнопки: к прошлой задаче не вернуться */
.dots {
  margin: 0;
  padding: 0 0 4px;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.dot {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 900;
  font-size: 15px;
  background: var(--c-card);
  color: var(--c-ink-2);
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
}

.dot--clean {
  background: var(--c-green);
  color: var(--c-green-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-green-edge);
}

.dot--failed {
  background: var(--c-coral);
  color: var(--c-coral-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-coral-edge);
}

.dot--now {
  background: var(--c-yellow);
  color: var(--c-yellow-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-yellow-edge);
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

/* Вступление и итог — карточка Puzzle.dc.html; итог окрашен как заметка «верно» или «ошибка» */
.panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  max-width: 760px;
  padding: 26px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.panel--green {
  border-color: var(--c-green);
  background: var(--c-green-soft-2);
}

.panel--coral {
  border-color: var(--c-coral-soft-line);
  background: var(--c-coral-soft);
}

.panel__title {
  margin: 0;
  font-size: 26px;
  line-height: 1.2;
}

.panel__text {
  margin: 0;
  font-size: 18px;
}

.panel__btn {
  margin-top: 8px;
  padding: 0 24px;
}

.rules {
  margin: 0;
  padding-left: 22px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 18px;
}

.topics {
  margin: 0;
  font-size: 16px;
  color: var(--c-ink-2);
}

.layout {
  display: flex;
  flex-wrap: wrap;
  gap: 28px 32px;
  align-items: flex-start;
}

.board-col {
  flex: 1 1 380px;
  min-width: 0;
  max-width: 540px;
  padding-bottom: 8px;
}

/* Липкий ряд — как в уроке */
.bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  margin: 0 calc(-1 * var(--page-pad) - env(safe-area-inset-right)) -32px calc(-1 * var(--page-pad) - env(safe-area-inset-left));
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

.focus-box:focus,
.panel:focus {
  outline: none;
}

.panel__btn:disabled,
.bar__inner .btn:disabled {
  opacity: 0.5;
  cursor: default;
  transform: none;
}

/* Телефон: шапка короче, доска почти от края до края (П-4, П-9) */
@media (max-width: 600px) {
  .exam {
    padding-top: 12px;
    gap: 14px;
  }

  .crumb {
    display: none;
  }

  .h1 {
    font-size: 22px;
  }

  .dots {
    gap: 4px;
  }

  .dot {
    width: 26px;
    height: 26px;
    font-size: 13px;
  }

  .layout {
    gap: 16px;
  }

  .board-col {
    flex-basis: 100%;
    max-width: none;
    margin-inline: calc(8px - var(--page-pad));
  }

  .panel {
    padding: 20px;
  }

  .panel__title {
    font-size: 22px;
  }
}
</style>
