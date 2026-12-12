<script setup lang="ts">
/** «Эта неделя» (Progress.dc.html): семь кружков с понедельника, в одну строку и на телефоне (07 П-8). */
import { computed } from 'vue';
import type { WeekDay } from '../../progress/insights';

const props = defineProps<{ days: readonly WeekDay[]; today: string }>();

const list = (xs: readonly WeekDay[]): string => xs.map((d) => d.long).join(', ');

/** Подпись для диктора: кружки сами по себе ничего не говорят. */
const label = computed(() => {
  const done = props.days.filter((d) => d.state === 'done');
  const missed = props.days.filter((d) => d.state === 'missed');
  const today = props.days.find((d) => d.day === props.today);
  const parts = [
    done.length ? `занимались — ${list(done)}` : 'занятий пока не было',
    ...(missed.length ? [`пропущено — ${list(missed)}`] : []),
    ...(today ? [`сегодня ${today.long}`] : []),
  ];
  return `Эта неделя: ${parts.join('; ')}`;
});
</script>

<template>
  <section class="card week" aria-labelledby="week-title" data-testid="progress-week">
    <h2 id="week-title" class="card__title">Эта неделя</h2>
    <div class="days" role="img" :aria-label="label">
      <div v-for="d in days" :key="d.day" class="day" :data-state="d.state">
        <div class="day__disc">
          <svg v-if="d.state === 'done'" aria-hidden="true" width="22" height="22" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
            <path d="m9 21 8 8 15-17" />
          </svg>
        </div>
        <div class="day__name">{{ d.short }}</div>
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

/* 7 × 40 + 6 × 4 = 304 px — помещается в карточку на телефоне шириной 390 px */
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 44px));
  gap: 4px clamp(4px, 1.5vw, 10px);
}

.day {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.day__disc {
  width: 100%;
  max-width: 44px;
  aspect-ratio: 1;
  box-sizing: border-box;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  box-shadow: 0 4px 0 var(--c-card-line);
  color: var(--c-green-ink);
}

.day[data-state='done'] .day__disc {
  background: var(--c-green);
  border-color: var(--c-green-edge);
  box-shadow: 0 4px 0 var(--c-green-edge);
}

.day__name {
  font-size: var(--fs-small);
  font-weight: 900;
  color: var(--c-ink-2);
}

.day[data-state='today'] .day__name {
  color: var(--c-ink);
}
</style>
