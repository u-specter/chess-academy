<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import EmptyState from '../components/EmptyState.vue';
import GameTabs from '../components/GameTabs.vue';
import type { Topic } from '../content/types';
import { GAME_TITLE, loadCatalog, loadTopics, type CatalogLesson } from '../lessons/catalog';
import { buildCourse } from '../lessons/course';
import { currentStage, dailyProgress, revancheSummary } from '../lessons/today';
import { plural } from '../lib/plural';
import { progressStore } from '../lib/progress';
import { activeDays, weekProgress } from '../progress/activity';
import { dayKey, now } from '../progress/clock';
import type { Attempt, ExamRecord, ReviewCard } from '../progress/types';
import type { GameId } from '../puzzles/types';
import TodayPath from './today/TodayPath.vue';
import TodaySide from './today/TodaySide.vue';

/**
 * «Сегодня» — design/screens/Main.dc.html: вкладки игр, баннер этапа, путь тем этапа и экзамен,
 * справа — задачи дня, реванш и цель недели. При открытии путь прокручивается к теме «сейчас» (07 П-6).
 * Игра живёт в адресе (?game=); без него — игра, в которой занимались последней.
 */
const route = useRoute();
const router = useRouter();

const topics = shallowRef<readonly Topic[]>([]);
const catalog = shallowRef<readonly CatalogLesson[]>([]);
const completed = ref<Readonly<Record<string, number>>>({});
const exams = ref<Readonly<Record<string, ExamRecord>>>({});
const attempts = shallowRef<readonly Attempt[]>([]);
const cards = shallowRef<readonly ReviewCard[]>([]);
const moment = ref(now());
const status = ref<'loading' | 'ready' | 'error'>('loading');
const error = ref('');

/** Загрузка; повторяется, когда приложение возвращают из фона, — открытое со вчера «Сегодня» не врёт про день. */
async function load(): Promise<void> {
  try {
    [topics.value, catalog.value] = await Promise.all([loadTopics(), loadCatalog()]);
    const store = await progressStore();
    [completed.value, exams.value, attempts.value, cards.value] = await Promise.all([
      store.lessons(),
      store.exams(),
      store.attempts(),
      store.cards(),
    ]);
    moment.value = now();
    status.value = 'ready';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    status.value = 'error';
  }
}

function onVisible(): void {
  if (document.visibilityState === 'visible' && status.value !== 'loading') void load();
}

onMounted(() => {
  void load();
  document.addEventListener('visibilitychange', onVisible);
});
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible));

const GAME_IDS: readonly GameId[] = ['chess', 'russian', 'international'];

/** Последняя игра, в которой решали задачи или проходили урок. */
const lastGame = computed<GameId>(() => {
  const fromAttempts = attempts.value.map((a) => ({ game: a.game, at: a.at }));
  const fromLessons = Object.entries(completed.value).map(([id, at]) => ({ game: id.split('.')[0], at }));
  const latest = [...fromAttempts, ...fromLessons].sort((a, b) => b.at - a.at)[0];
  return GAME_IDS.find((g) => g === latest?.game) ?? 'chess';
});
const game = computed<GameId>(() => GAME_IDS.find((g) => g === route.query.game) ?? lastGame.value);

function selectGame(id: GameId): void {
  if (id !== game.value || route.query.game !== id) void router.replace({ path: '/', query: { game: id } });
}

const today = computed(() => dayKey(moment.value));
const map = computed(() =>
  buildCourse(game.value, topics.value, catalog.value, completed.value, { records: exams.value, today: today.value }),
);
const current = computed(() => currentStage(map.value));
const steps = computed(() => Object.fromEntries(catalog.value.map((c) => [c.lesson.id, c.lesson.steps.length])));

const STAGE_COUNT = 4;
const eyebrow = computed(() => {
  const c = current.value;
  if (!c) return '';
  const stage = c.stage.n === 0 ? 'вводный этап' : `этап ${c.stage.n} из ${STAGE_COUNT}`;
  return `Круг ${c.circle.n} · ${stage}`;
});
const title = computed(() => {
  const c = current.value;
  return c ? `${GAME_TITLE[game.value]}: ${c.stage.name.toLowerCase()}` : 'Сегодня';
});
const stageCount = computed(() => {
  const c = current.value;
  if (!c) return '';
  const total = c.stage.nodes.length;
  const head = `${c.stage.done} из ${total} ${plural(total, ['темы', 'тем', 'тем'])}`;
  return c.stage.exam?.status === 'passed' ? `${head} · экзамен сдан` : head;
});

const daily = computed(() => dailyProgress(attempts.value, game.value, today.value));
const revanche = computed(() => revancheSummary(cards.value, attempts.value, game.value, moment.value));
const week = computed(() => weekProgress(activeDays(attempts.value, completed.value), today.value));

// Тема «сейчас» на телефоне оказывается ниже края экрана — прокручиваем к ней (07 П-6).
// Отступ от нижней панели вкладок — scroll-margin-bottom узла «сейчас» (TodayPath.vue).
const PHONE = '(max-width: 600px)';
const pathEl = ref<HTMLElement | null>(null);
watch([status, game], async ([s]) => {
  if (s !== 'ready') return;
  await nextTick();
  const node = pathEl.value?.querySelector<HTMLElement>('[data-now]');
  if (!node) return;
  const rect = node.getBoundingClientRect();
  const below = parseFloat(getComputedStyle(node).scrollMarginBottom) || 0;
  if (rect.top >= 0 && rect.bottom <= window.innerHeight - below) return;
  // Телефон — тема посередине экрана; широкий экран — ровно настолько, чтобы она показалась над панелью вкладок.
  node.scrollIntoView({ block: window.matchMedia(PHONE).matches ? 'center' : 'nearest' });
});
</script>

<template>
  <main class="today">
    <template v-if="status !== 'ready'">
      <h1 class="sr-only">Сегодня</h1>
      <p v-if="status === 'loading'" class="muted" role="status">Загружаем…</p>
      <EmptyState v-else title="«Сегодня» не открылось" :text="error" />
    </template>

    <template v-else>
      <div ref="pathEl" class="main-col">
        <GameTabs :value="game" @select="selectGame" />

        <section class="stage" aria-labelledby="today-title">
          <div class="banner" data-testid="today-banner">
            <div>
              <div v-if="eyebrow" class="banner__eyebrow">{{ eyebrow }}</div>
              <h1 id="today-title" class="banner__title">{{ title }}</h1>
            </div>
            <div v-if="stageCount" class="banner__count">{{ stageCount }}</div>
          </div>

          <TodayPath v-if="current" :game="game" :stage="current.stage" :steps="steps" />
          <EmptyState v-else title="Темы этой игры готовятся" text="Пока можно решать задачи — они уже собраны." />
        </section>
      </div>

      <TodaySide :game="game" :daily="daily" :revanche="revanche" :week="week" />
    </template>
  </main>
</template>

<style scoped>
.today {
  max-width: var(--page-max);
  box-sizing: border-box;
  margin: 0 auto;
  padding: 32px var(--page-pad) 72px;
  padding-left: calc(var(--page-pad) + env(safe-area-inset-left));
  padding-right: calc(var(--page-pad) + env(safe-area-inset-right));
  display: flex;
  flex-wrap: wrap;
  gap: 40px;
  align-items: flex-start;
}

.main-col {
  flex: 1 1 380px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.stage {
  display: flex;
  flex-direction: column;
  gap: inherit;
}

.muted {
  margin: 0;
  color: var(--c-ink-2);
}

/* Баннер этапа — фиолетовая «толстая» плашка Main.dc.html */
.banner {
  background: var(--c-purple);
  color: var(--c-purple-ink);
  border-radius: var(--r-card);
  padding: 22px 26px;
  box-shadow: 0 var(--edge-tile) 0 var(--c-purple-edge);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
}

.banner__eyebrow {
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--c-purple-soft-2);
}

.banner__title {
  margin: 0;
  font-size: clamp(30px, 5vw, 40px);
  font-weight: 900;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.banner__count {
  font-weight: 900;
  font-size: 18px;
}

@media (max-width: 600px) {
  .today {
    padding-top: 16px;
    gap: 28px;
  }

  .main-col {
    gap: 20px;
  }

  .banner {
    padding: 18px 20px;
  }

  .banner__title {
    font-size: 26px;
  }
}
</style>
