<script setup lang="ts">
/** Вкладки игр: «толстые» кнопки 48px с aria-pressed, как в Course.dc.html и Puzzle.dc.html. */
import type { GameId } from '../puzzles/types';

import { computed } from 'vue';

/** `games` — какие вкладки показать (на «Сегодня» — выбранные при знакомстве); без него — все три. */
const props = defineProps<{ value: GameId; games?: readonly GameId[] }>();
const emit = defineEmits<{ select: [game: GameId] }>();

const GAMES: readonly { id: GameId; label: string }[] = [
  { id: 'chess', label: 'Шахматы' },
  { id: 'russian', label: 'Русские шашки' },
  { id: 'international', label: 'Международные' },
];
const shown = computed(() => (props.games?.length ? GAMES.filter((g) => props.games!.includes(g.id)) : GAMES));
</script>

<template>
  <div class="tabs" role="group" aria-label="Игра">
    <button
      v-for="g in shown"
      :key="g.id"
      type="button"
      class="tab-btn"
      :aria-pressed="g.id === value"
      @click="emit('select', g.id)"
    >
      {{ g.label }}
    </button>
  </div>
</template>

<style scoped>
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
</style>
