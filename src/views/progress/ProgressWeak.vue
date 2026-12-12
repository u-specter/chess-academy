<script setup lang="ts">
/** «Слабые места» (Progress.dc.html, research/06 §4.8): тема, где ошибок не меньше трёх и результат ниже среднего по игре. */
import { RouterLink } from 'vue-router';
import { GAME_TITLE } from '../../lessons/catalog';
import { plural } from '../../lib/plural';
import { WEAK_MIN_MISTAKES, type WeakSpot } from '../../progress/insights';
import { motifName } from '../../puzzles/motifs';

defineProps<{ spots: readonly WeakSpot[]; partial?: boolean }>();

const title = (motif: string): string => {
  const name = motifName(motif);
  return name.charAt(0).toUpperCase() + name.slice(1);
};
const text = (w: WeakSpot): string =>
  `${w.mistakes} ${plural(w.mistakes, ['ошибка', 'ошибки', 'ошибок'])} в ${w.tasks} ${plural(w.tasks, ['задаче', 'задачах', 'задачах'])}.`;
const train = (w: WeakSpot) => ({ path: '/puzzles', query: { game: w.game, motif: w.motif } });
</script>

<template>
  <section class="weak" aria-labelledby="weak-title" data-testid="progress-weak">
    <h2 id="weak-title" class="title">Слабые места</h2>
    <div v-if="spots.length" class="grid">
      <div v-for="w in spots" :key="`${w.game}:${w.motif}`" class="spot" :data-motif="w.motif">
        <div class="spot__game">{{ GAME_TITLE[w.game] }}</div>
        <h3 class="spot__title">{{ title(w.motif) }}</h3>
        <p class="spot__text">
          {{ text(w) }}
          <template v-if="w.fresh === 0"> Новых задач по этой теме пока нет.</template>
        </p>
        <RouterLink v-if="w.fresh > 0" class="btn btn--coral" :to="train(w)" :aria-label="`Потренировать: ${motifName(w.motif)}`">
          Потренировать
        </RouterLink>
      </div>
    </div>
    <p v-else-if="partial" class="empty">Задачи не загрузились — слабые места посчитаем, когда появится сеть.</p>
    <p v-else class="empty">
      Слабых мест не видно. Тема попадает сюда, когда в ней не меньше {{ WEAK_MIN_MISTAKES }} ошибок и результат ниже
      вашего среднего по игре.
    </p>
  </section>
</template>

<style scoped>
.weak {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.title {
  margin: 0;
  font-size: 26px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  gap: 18px;
  padding-bottom: 6px;
}

.spot {
  background: var(--c-coral-soft);
  border: var(--line) solid var(--c-coral-soft-line);
  border-radius: var(--r-card);
  padding: 22px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.spot__game {
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--c-coral-deep);
}

.spot__title {
  margin: 0;
  font-size: 24px;
  color: var(--c-coral-ink);
}

.spot__text {
  margin: 0;
  flex-grow: 1;
  font-size: 16px;
  color: var(--c-coral-soft-ink);
}

.empty {
  margin: 0;
  padding: 22px;
  border: var(--line) dashed var(--c-dash);
  border-radius: var(--r-card);
  color: var(--c-ink-2);
  font-size: 16px;
}
</style>
