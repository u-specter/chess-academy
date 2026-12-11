<script setup lang="ts">
import type { LabMode } from './board-lab';

/** Правая колонка экрана «Доска»: условие, ход партии, вердикт, подсказка, кнопки. Карточки — из Puzzle.dc.html. */
defineProps<{
  mode: LabMode;
  status: string;
  moveList: string;
  verdict: 'solved' | 'wrong' | null;
  wrongMove: string;
  message: string;
}>();

const emit = defineEmits<{ reset: [] }>();

const showHint = defineModel<boolean>('hint', { default: false });
const showSolution = defineModel<boolean>('solution', { default: false });
</script>

<template>
  <div class="side">
    <div class="card">
      <div class="counter">{{ status }}</div>
      <h2 class="task">{{ mode.task }}</h2>
      <div v-if="mode.theme" class="muted">Тема: {{ mode.theme }}</div>
      <div v-if="moveList" class="moves" data-testid="moves">{{ moveList }}</div>
    </div>

    <div v-if="message" class="note note--coral" role="status" data-testid="message">
      <div class="note__text">{{ message }}</div>
    </div>

    <div v-if="verdict === 'solved'" class="note note--green" role="status">
      <div class="note__head">Верно</div>
      <div class="note__text">{{ mode.solution }}</div>
    </div>
    <div v-else-if="verdict === 'wrong'" class="note note--coral" role="status">
      <div class="note__head">Не то</div>
      <div class="note__text">Ход {{ wrongMove }} не решает задачу. Попробуйте ещё раз.</div>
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
      <button type="button" class="btn btn--green" @click="emit('reset')">Сначала</button>
    </div>

    <slot />
  </div>
</template>

<style scoped>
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
</style>
