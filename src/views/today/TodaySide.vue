<script setup lang="ts">
/** Правая колонка «Сегодня» (Main.dc.html): задачи дня, реванш, цель недели. */
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { DailyProgress, RevancheSummary } from '../../lessons/today';
import { plural } from '../../lib/plural';
import type { WeekProgress } from '../../progress/activity';
import { POINTS } from '../../progress/points';
import type { GameId } from '../../puzzles/types';

const props = defineProps<{
  game: GameId;
  daily: DailyProgress;
  revanche: RevancheSummary;
  week: WeekProgress;
}>();

const puzzlesLink = computed(() => ({ path: '/puzzles', query: { game: props.game } }));

const TASKS = ['задача', 'задачи', 'задач'] as const;
/** «Решено 21 задачу» — винительный падеж. */
const TASKS_ACC = ['задачу', 'задачи', 'задач'] as const;
const POINT_FORMS = ['очко', 'очка', 'очков'] as const;
const DAYS = ['дня', 'дней', 'дней'] as const;

const dailyDone = computed(() => props.daily.solved >= props.daily.size);
const dailyTitle = computed(() => {
  if (dailyDone.value) return 'На сегодня всё!';
  const { size } = props.daily;
  const points = size * POINTS.clean;
  return `${size} ${plural(size, TASKS)}, до +${points} ${plural(points, POINT_FORMS)}`;
});
const dailyText = computed(() => {
  const { solved, size } = props.daily;
  if (solved === 0 && props.revanche.due > 0) return 'Сначала реванш по ошибкам, потом новые задачи около вашего рейтинга.';
  if (solved === 0) return 'Новые задачи около вашего рейтинга.';
  if (dailyDone.value) return `Решено ${solved} ${plural(solved, TASKS_ACC)}. Можно ещё — очки начисляются как обычно.`;
  return `Решено ${solved} из ${size}.`;
});
const dailyButton = computed(() => (props.daily.solved === 0 ? 'Решать' : dailyDone.value ? 'Ещё задачи' : 'Продолжить'));
/** Квадратики задач: сколько уже решено сегодня. Форма — как на макете: шахматы — квадрат, шашки — кружок. */
const marks = computed(() => Array.from({ length: props.daily.size }, (_, i) => i < props.daily.solved));

const revancheTitle = computed(() => {
  const n = props.revanche.due;
  return `${n} ${plural(n, ['ошибка ждёт', 'ошибки ждут', 'ошибок ждут'])} реванша`;
});
const laterText = computed(() => {
  const n = props.revanche.active;
  return `${n} ${plural(n, ['ошибка вернётся', 'ошибки вернутся', 'ошибок вернутся'])} позже — по расписанию повторений.`;
});

const weekPercent = computed(() => Math.min(100, Math.round((props.week.done / props.week.goal) * 100)));
const weekText = computed(() => `${props.week.done} из ${props.week.goal} ${plural(props.week.goal, DAYS)}`);
</script>

<template>
  <aside class="side" aria-label="Задачи и цели на сегодня">
    <section class="card" data-testid="today-daily" aria-labelledby="daily-title">
      <div class="eyebrow">Задачи дня</div>
      <h2 id="daily-title" class="card__title">{{ dailyTitle }}</h2>
      <div class="marks" :class="`marks--${game}`" role="img" :aria-label="`Решено сегодня: ${daily.solved} из ${daily.size}`">
        <span v-for="(on, i) in marks" :key="i" class="mark" :class="{ 'mark--on': on }" />
      </div>
      <p class="card__text">{{ dailyText }}</p>
      <RouterLink :to="puzzlesLink" class="btn btn--yellow card__btn" data-testid="today-daily-go">{{ dailyButton }}</RouterLink>
    </section>

    <section v-if="revanche.due > 0" class="card card--coral" data-testid="today-revanche" aria-labelledby="revanche-title">
      <h2 id="revanche-title" class="card__title">{{ revancheTitle }}</h2>
      <p class="card__text">Решите каждую дважды, в разные дни, — и она уйдёт.</p>
      <RouterLink :to="puzzlesLink" class="btn btn--coral card__btn">Отыграться</RouterLink>
    </section>
    <section v-else-if="revanche.active > 0" class="card" data-testid="today-revanche" aria-labelledby="revanche-title">
      <h2 id="revanche-title" class="card__title card__title--small">Реванш на сегодня отыгран</h2>
      <p class="card__text">{{ laterText }}</p>
    </section>

    <section class="card" data-testid="today-week" aria-labelledby="week-title">
      <div class="week__head">
        <h2 id="week-title" class="week__title">Цель недели</h2>
        <span class="week__count">{{ weekText }}</span>
      </div>
      <div class="bar" role="img" :aria-label="`Учебных дней на этой неделе: ${week.done} из ${week.goal}`">
        <div class="bar__fill" :style="{ width: `${weekPercent}%` }" />
      </div>
      <p class="card__text">
        {{ week.reached ? 'Цель выполнена — отличная неделя!' : 'День засчитывается за урок, задачу или экзамен.' }}
      </p>
    </section>
  </aside>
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
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.card--coral {
  background: var(--c-coral-soft);
  border-color: var(--c-coral-soft-line);
  color: var(--c-coral-ink);
  gap: 12px;
}

.eyebrow {
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--c-link);
}

.card__title {
  margin: 0;
  font-size: 30px;
  font-weight: 900;
  line-height: 1.1;
}

.card--coral .card__title,
.card__title--small {
  font-size: 26px;
}

.card__text {
  margin: 0;
  font-size: 15px;
  color: var(--c-ink-2);
}

.card--coral .card__text {
  color: var(--c-coral-ink);
}

.card__btn {
  align-self: flex-start;
}

/* Квадратики задач дня: цвет игры, как на макете; ещё не решённые — серые */
.marks {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mark {
  width: 28px;
  height: 28px;
  border-radius: var(--r-tag);
  background: var(--c-locked);
}

.marks--russian .mark,
.marks--international .mark {
  border-radius: 50%;
}

.marks--chess .mark--on {
  background: var(--c-purple);
}

.marks--russian .mark--on {
  background: var(--c-yellow);
  box-shadow: inset 0 0 0 var(--line) var(--c-yellow-edge);
}

.marks--international .mark--on {
  background: var(--c-dark);
}

.week__head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-weight: 900;
}

.week__title {
  margin: 0;
  font-size: 17px;
  font-weight: 900;
}

.week__count {
  color: var(--c-green-deep);
}

.bar {
  height: 18px;
  border-radius: var(--r-tag);
  background: var(--c-locked);
  overflow: hidden;
}

.bar__fill {
  height: 100%;
  border-radius: inherit;
  background: var(--c-green);
}

@media (max-width: 600px) {
  .card {
    padding: 20px;
  }

  /* Десять задач — в одну строку на 390px */
  .marks {
    gap: 6px;
  }

  .mark {
    width: 24px;
    height: 24px;
  }

  .card__title {
    font-size: 26px;
  }

  .card--coral .card__title,
  .card__title--small {
    font-size: 22px;
  }
}
</style>
