<script setup lang="ts">
/** «По играм» (Progress.dc.html): пройденные темы каждой игры — те же цифры, что на «Курсе». */
import { plural } from '../../lib/plural';
import type { GameId } from '../../puzzles/types';

export interface GameRow {
  readonly game: GameId;
  readonly title: string;
  readonly done: number;
  readonly total: number;
}

defineProps<{ rows: readonly GameRow[] }>();

const percent = (r: GameRow): number => (r.total === 0 ? 0 : Math.round((r.done / r.total) * 100));
const topics = (r: GameRow): string => `${r.done} из ${r.total} ${plural(r.total, ['темы', 'тем', 'тем'])}`;
const barLabel = (r: GameRow): string => {
  const p = percent(r);
  return `${r.title}: пройдено ${p} ${plural(p, ['процент', 'процента', 'процентов'])}`;
};
</script>

<template>
  <section class="card games" aria-labelledby="games-title" data-testid="progress-games">
    <h2 id="games-title" class="card__title">По играм</h2>
    <div v-for="r in rows" :key="r.game" class="row" :data-game="r.game">
      <div class="row__head">
        <span>{{ r.title }}</span>
        <span class="row__count">{{ topics(r) }}</span>
      </div>
      <div class="bar" role="img" :aria-label="barLabel(r)">
        <div v-if="r.done > 0" class="bar__fill" :style="{ width: `${percent(r)}%` }" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.card {
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.card__title {
  margin: 0;
  font-size: 24px;
}

.row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.row__head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0 12px;
  font-weight: 900;
}

.row__count {
  color: var(--c-ink-2);
}

.bar {
  height: 18px;
  border-radius: var(--r-bar);
  background: var(--c-locked);
}

.bar__fill {
  height: 100%;
  border-radius: var(--r-bar);
  background: var(--c-purple);
}

.row[data-game='russian'] .bar__fill {
  background: var(--c-yellow-deep);
}

.row[data-game='international'] .bar__fill {
  background: var(--c-yellow);
}
</style>
