<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { Outcome } from '../../progress/types';
import { playedText, solutionText, type Run } from '../../puzzles/runner';
import { taskText } from '../../puzzles/texts';

/**
 * Карточка задачи экзамена. Без названия темы и без подсказок (06 §4.4): у шашек условие нейтральное —
 * в пакете оно подсказывает правило («бить обязательно»), а экзамен проверяет именно его.
 * Разметка карточки и заметок — из Puzzle.dc.html.
 */
const props = defineProps<{
  run: Run;
  counter: string;
  outcome: Outcome | null;
  wrongText: string;
  ruleMessage: string;
  replying: boolean;
}>();

const task = computed(() => {
  const r = props.run;
  if (r.game === 'chess') return taskText(r.puzzle, r.side);
  return `${r.side === 'w' ? 'Ход белых' : 'Ход чёрных'}. Найдите верный ход.`;
});
const moves = computed(() => playedText(props.run));
const solution = computed(() => (props.outcome === 'failed' ? solutionText(props.run.puzzle) : ''));

/** Сообщение должно быть видно над липким рядом кнопок: докручиваем к нему (как в уроке). */
const feedbackEl = ref<HTMLElement | null>(null);
watch(
  () => [props.outcome, props.replying, props.ruleMessage] as const,
  async () => {
    await nextTick();
    feedbackEl.value?.scrollIntoView({ block: 'nearest' });
  },
);

const announcement = computed(() => {
  if (props.outcome === 'clean') return 'Верно.';
  if (props.outcome === 'failed') return `Ошибка. ${props.wrongText} Решение: ${solution.value}`;
  if (props.replying) return 'Верно! Соперник отвечает.';
  return props.ruleMessage;
});
</script>

<template>
  <div class="side">
    <div class="sr-only" role="status" aria-live="polite">{{ announcement }}</div>

    <div ref="feedbackEl" class="feedback">
      <div v-if="replying" class="note note--purple">
        <div class="note__text">Верно! Соперник отвечает…</div>
      </div>

      <div v-if="ruleMessage && !outcome" class="note note--yellow" data-testid="message">
        <div class="note__text">{{ ruleMessage }}</div>
      </div>

      <div v-if="outcome === 'clean'" class="note note--green" data-testid="solved">
        <div class="note__head">Верно</div>
        <div class="note__text">Задача засчитана.</div>
      </div>

      <div v-if="outcome === 'failed'" class="note note--coral" data-testid="wrong">
        <div class="note__head">Ошибка</div>
        <div class="note__text">{{ wrongText }}</div>
        <div class="note__text note__extra">Решение: {{ solution }}. Задача уйдёт в реванш.</div>
      </div>
    </div>

    <div class="card" data-testid="exam-puzzle" :data-puzzle-id="run.puzzle.id" :data-ply="run.ply">
      <div class="counter" data-testid="counter">{{ counter }}</div>
      <h2 class="task" data-testid="task" tabindex="-1">{{ task }}</h2>
      <div class="muted">Без подсказок. Тема откроется в итогах экзамена.</div>
      <div v-if="moves" class="moves">{{ moves }}</div>
    </div>
  </div>
</template>

<style scoped>
.side {
  flex: 1 1 320px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.feedback {
  display: flex;
  flex-direction: column;
  gap: 16px;
  scroll-margin-bottom: calc(var(--button-h) + 40px + env(safe-area-inset-bottom));
}

.feedback:empty {
  display: none;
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

/* Счётчик экзамена — тёмный, цвет экзамена из DESIGN.md */
.counter {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--r-tag);
  background: var(--c-dark);
  color: var(--c-dark-ink);
  font-size: var(--fs-small);
  font-weight: 900;
}

.task {
  margin: 0;
  font-size: 26px;
  line-height: 1.2;
}

.muted {
  font-size: 16px;
  color: var(--c-ink-2);
}

.moves {
  font-size: 17px;
  font-weight: 800;
}

.note {
  padding: 16px 20px;
  border: var(--line) solid;
  border-radius: var(--r-note);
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

.note__extra {
  margin-top: 6px;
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

.note--coral {
  border-color: var(--c-coral-soft-line);
  background: var(--c-coral-soft);
}

.note--coral .note__head {
  color: var(--c-coral-edge);
}

.note--purple {
  border-color: var(--c-purple);
  background: var(--c-purple-soft);
}

@media (max-width: 600px) {
  .card {
    padding: 18px 20px;
    gap: 8px;
  }

  .task {
    font-size: 21px;
  }
}
</style>
