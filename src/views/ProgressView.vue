<script setup lang="ts">
/**
 * Экран «Прогресс» (веха M7, Progress.dc.html): плитки, неделя, полосы по играм, слабые места, награды.
 * Всё считается из сохранённых попыток, уроков, экзаменов и карточек реванша — экран ничего не записывает.
 */
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { RouterLink } from 'vue-router';
import AppIcon from '../components/AppIcon.vue';
import PageShell from '../components/PageShell.vue';
import type { Topic } from '../content/types';
import { GAME_TITLE, loadCatalog, loadTopics, type CatalogLesson } from '../lessons/catalog';
import { buildCourse } from '../lessons/course';
import { plural } from '../lib/plural';
import { progressStore, refreshStats } from '../lib/progress';
import { activeDays, WEEK_GOAL } from '../progress/activity';
import { awards } from '../progress/awards';
import { dayKey, now } from '../progress/clock';
import { firstTry, weakSpots, weekDays, type WeakSpot } from '../progress/insights';
import { streakDays } from '../progress/streak';
import type { Attempt, ExamRecord, Profile, ReviewCard } from '../progress/types';
import { loadPack } from '../puzzles/packs';
import type { GameId } from '../puzzles/types';
import ProgressAwards from './progress/ProgressAwards.vue';
import ProgressGames, { type GameRow } from './progress/ProgressGames.vue';
import ProgressWeak from './progress/ProgressWeak.vue';
import ProgressWeek from './progress/ProgressWeek.vue';

const GAME_IDS: readonly GameId[] = ['chess', 'russian', 'international'];

const topics = shallowRef<readonly Topic[]>([]);
const catalog = shallowRef<readonly CatalogLesson[]>([]);
const lessons = ref<Readonly<Record<string, number>>>({});
const exams = ref<Readonly<Record<string, ExamRecord>>>({});
const attempts = shallowRef<readonly Attempt[]>([]);
const cards = shallowRef<readonly ReviewCard[]>([]);
const profile = shallowRef<Profile | null>(null);
const points = ref(0);
const weak = shallowRef<readonly WeakSpot[]>([]);
/** Пакет задач какой-то игры не загрузился (нет сети, а он ещё не в кэше): слабые места по ней не посчитаны. */
const weakPartial = ref(false);
const today = ref(dayKey(now()));
const status = ref<'loading' | 'ready' | 'error'>('loading');
const error = ref('');

interface WeakResult {
  readonly spots: WeakSpot[];
  readonly partial: boolean;
}

/**
 * Слабые места — только по играм, где уже решали: пакет шахмат весит около 500 КБ.
 * Пакет, который не загрузился, пропускается: остальной экран считается без сети.
 */
async function loadWeak(list: readonly Attempt[]): Promise<WeakResult> {
  const games = GAME_IDS.filter((g) => list.some((a) => a.game === g && a.rated));
  const packs = await Promise.all(games.map((g) => loadPack(g).catch(() => null)));
  return {
    spots: games.flatMap((g, i) => {
      const pack = packs[i];
      return pack ? weakSpots(g, list, pack) : [];
    }),
    partial: packs.some((p) => p === null),
  };
}

/** Номер последней загрузки: ответ более ранней, пришедший позже, не перезаписывает свежие цифры. */
let request = 0;

async function load(): Promise<void> {
  const seq = ++request;
  try {
    [topics.value, catalog.value] = await Promise.all([loadTopics(), loadCatalog()]);
    const store = await progressStore();
    const [l, e, a, c, p, pts] = await Promise.all([
      store.lessons(),
      store.exams(),
      store.attempts(),
      store.cards(),
      store.profile(),
      store.points(),
    ]);
    const w = await loadWeak(a);
    if (seq !== request) return;
    [lessons.value, exams.value, attempts.value, cards.value, profile.value, points.value] = [l, e, a, c, p, pts];
    [weak.value, weakPartial.value] = [w.spots, w.partial];
    today.value = dayKey(now());
    status.value = 'ready';
    // Шапка считает серию и очки теми же функциями — обновляем её вместе с экраном
    void refreshStats();
  } catch (err) {
    if (seq !== request) return;
    // Неудачное обновление из фона не прячет уже посчитанный экран
    if (status.value === 'ready') return;
    error.value = err instanceof Error ? err.message : String(err);
    status.value = 'error';
  }
}

/** Вернулись в приложение из фона — цифры могли устареть (новый день, решённые задачи). */
function onVisible(): void {
  if (document.visibilityState === 'visible' && status.value !== 'loading') void load();
}

onMounted(() => {
  void load();
  document.addEventListener('visibilitychange', onVisible);
});
onUnmounted(() => document.removeEventListener('visibilitychange', onVisible));

/** Игры из знакомства; без него — все три. Одни и те же для плитки «тем пройдено» и для полос. */
const myGames = computed<readonly GameId[]>(() => profile.value?.games ?? GAME_IDS);
const active = computed(() => activeDays(attempts.value, lessons.value));
const streak = computed(() => streakDays(active.value, today.value));
const solved = computed(() => firstTry(attempts.value));

const rows = computed<GameRow[]>(() =>
  myGames.value.map((game) => {
    const map = buildCourse(game, topics.value, catalog.value, lessons.value, { records: exams.value, today: today.value });
    return { game, title: GAME_TITLE[game], done: map.done, total: map.total };
  }),
);
const topicsDone = computed(() => rows.value.reduce((s, r) => s + r.done, 0));
const topicsTotal = computed(() => rows.value.reduce((s, r) => s + r.total, 0));

const week = computed(() => weekDays(active.value, today.value));
const awardList = computed(() =>
  awards({
    attempts: attempts.value,
    lessons: lessons.value,
    exams: exams.value,
    cards: cards.value,
    active: active.value,
    weekGoal: profile.value?.weekGoal ?? WEEK_GOAL,
  }),
);

const tiles = computed(() => [
  { id: 'streak', color: 'orange', value: String(streak.value), label: plural(streak.value, ['день подряд', 'дня подряд', 'дней подряд']) },
  { id: 'points', color: 'yellow', value: String(points.value), label: plural(points.value, ['очко', 'очка', 'очков']) },
  {
    id: 'first-try',
    color: 'green',
    value: `${solved.value.clean} из ${solved.value.total}`,
    label: `${plural(solved.value.total, ['задачи', 'задач', 'задач'])} с первого раза`,
  },
  {
    id: 'topics',
    color: 'purple',
    value: `${topicsDone.value} из ${topicsTotal.value}`,
    label: `${plural(topicsTotal.value, ['темы', 'тем', 'тем'])} пройдено`,
  },
]);
</script>

<template>
  <PageShell title="Прогресс">
    <!-- Вход в настройки — здесь, а не в шапке (07 Q3: в шапке и нижней панели места нет) -->
    <template #actions>
      <RouterLink to="/settings" class="btn btn--white settings-link" data-testid="open-settings">
        <AppIcon name="settings" :size="20" />
        Настройки
      </RouterLink>
    </template>
    <p v-if="status === 'loading'" class="muted" role="status">Считаем…</p>
    <p v-else-if="status === 'error'" class="error" role="alert">Не удалось посчитать прогресс: {{ error }}</p>
    <template v-else>
      <section class="tiles" aria-label="Сводка">
        <div v-for="t in tiles" :key="t.id" class="tile" :data-color="t.color" :data-testid="`tile-${t.id}`">
          <div class="tile__value">{{ t.value }}</div>
          <div class="tile__label">{{ t.label }}</div>
        </div>
      </section>

      <div class="pair">
        <ProgressWeek class="pair__week" :days="week" :today="today" />
        <ProgressGames class="pair__games" :rows="rows" />
      </div>

      <ProgressWeak :spots="weak" :partial="weakPartial" />
      <ProgressAwards :awards="awardList" />
    </template>

  </PageShell>
</template>

<style scoped>
.settings-link {
  gap: 8px;
  padding: 0 20px 0 16px;
  margin-bottom: var(--edge-button);
}

.muted,
.error {
  margin: 0;
  font-size: 16px;
  color: var(--c-ink-2);
}

.error {
  color: var(--c-coral-ink);
}

.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  gap: 18px;
  padding-bottom: var(--edge-tile);
}

.tile {
  --tile-bg: var(--c-orange);
  --tile-edge: var(--c-orange-edge);
  --tile-ink: var(--c-orange-ink);
  border-radius: var(--r-card);
  padding: 22px;
  background: var(--tile-bg);
  color: var(--tile-ink);
  box-shadow: 0 var(--edge-tile) 0 var(--tile-edge);
  container-type: inline-size;
}

.tile[data-color='yellow'] {
  --tile-bg: var(--c-yellow);
  --tile-edge: var(--c-yellow-edge);
  --tile-ink: var(--c-yellow-ink);
}

.tile[data-color='green'] {
  --tile-bg: var(--c-green);
  --tile-edge: var(--c-green-edge);
  --tile-ink: var(--c-green-ink);
}

.tile[data-color='purple'] {
  --tile-bg: var(--c-purple);
  --tile-edge: var(--c-purple-edge);
  --tile-ink: var(--c-purple-ink);
}

.tile__value {
  /* «14 из 18» в одну строку: на компьютере плитка уже, число уменьшается по её ширине */
  font-size: min(52px, 20cqi);
  white-space: nowrap;
  font-weight: 900;
  line-height: 1;
}

.tile__label {
  font-weight: 900;
}

.pair {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: stretch;
}

.pair__week {
  flex: 1 1 320px;
}

.pair__games {
  flex: 2 1 420px;
}
</style>
