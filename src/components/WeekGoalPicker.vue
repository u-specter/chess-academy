<script setup lang="ts">
import { WEEK_GOALS, weekGoalText } from '../lib/week-goal';

/** Цель недели — кружки дней 1–7 и подпись выбора. Общий для знакомства и настроек. */
defineProps<{ disabled?: boolean }>();
const goal = defineModel<number>({ required: true });
</script>

<template>
  <div class="picker">
    <div class="goals" role="group" aria-label="Дней в неделю">
      <button
        v-for="n in WEEK_GOALS"
        :key="n"
        type="button"
        class="goal"
        :aria-pressed="goal === n"
        :aria-label="weekGoalText(n)"
        :disabled="disabled"
        @click="goal = n"
      >
        {{ n }}
      </button>
    </div>
    <p class="goal-text" aria-live="polite">{{ weekGoalText(goal) }}</p>
  </div>
</template>

<style scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* Кружки дней — «толстые», как вкладки: грань 4px без размытия */
.goals {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding-bottom: var(--edge-tab);
}

.goal {
  width: var(--tap);
  height: var(--tap);
  border-radius: 50%;
  font: inherit;
  font-size: 18px;
  font-weight: 900;
  color: var(--c-ink);
  background: var(--c-card);
  border: 0;
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
  cursor: pointer;
}

.goal[aria-pressed='true'] {
  background: var(--c-green);
  color: var(--c-green-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-green-edge);
}

.goal:disabled {
  cursor: default;
}

.goal-text {
  margin: 0;
  font-size: 22px;
  font-weight: 900;
  color: var(--c-green-deep);
}
</style>
