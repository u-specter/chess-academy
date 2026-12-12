<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
import GameTabs from '../components/GameTabs.vue';
import type { Topic } from '../content/types';
import { loadCatalog, loadTopics, type CatalogLesson } from '../lessons/catalog';
import { buildCourse, type CourseNode, type StageExam } from '../lessons/course';
import { progressStore } from '../lib/progress';
import { dayKey, now } from '../progress/clock';
import type { ExamRecord } from '../progress/types';
import { plural } from '../lib/plural';
import type { GameId } from '../puzzles/types';

/**
 * Карта курса — design/screens/Course.dc.html. Этапы по кругам (CURRICULUM §2, вариант Б),
 * этап без тем свёрнут до цветной шапки (07 П-7), ряд кружков по центру.
 * Игра живёт в адресе (?game=), чтобы «‹ Курс» из урока возвращал на ту же вкладку.
 */
const route = useRoute();
const router = useRouter();

const topics = shallowRef<readonly Topic[]>([]);
const catalog = shallowRef<readonly CatalogLesson[]>([]);
const completed = ref<Readonly<Record<string, number>>>({});
const exams = ref<Readonly<Record<string, ExamRecord>>>({});
/** День считается при загрузке: вкладка, открытая со вчера, не покажет вчерашнюю «пересдачу завтра». */
const today = ref(dayKey(now()));
const status = ref<'loading' | 'ready' | 'error'>('loading');
const error = ref('');

onMounted(async () => {
  try {
    [topics.value, catalog.value] = await Promise.all([loadTopics(), loadCatalog()]);
    const store = await progressStore();
    today.value = dayKey(now());
    [completed.value, exams.value] = await Promise.all([store.lessons().catch(() => ({})), store.exams().catch(() => ({}))]);
    status.value = 'ready';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    status.value = 'error';
  }
});

const GAME_IDS: readonly GameId[] = ['chess', 'russian', 'international'];
const game = computed<GameId>(() => GAME_IDS.find((g) => g === route.query.game) ?? 'chess');

function selectGame(id: GameId): void {
  if (id !== game.value) void router.replace({ path: '/course', query: { game: id } });
}

const map = computed(() =>
  buildCourse(game.value, topics.value, catalog.value, completed.value, { records: exams.value, today: today.value }),
);

const TOPIC_FORMS = ['темы', 'тем', 'тем'] as const;
const lead = computed(() => {
  if (status.value !== 'ready') return '';
  const { done, total, now } = map.value;
  const head = `Пройдено ${done} из ${total} ${plural(total, TOPIC_FORMS)}.`;
  if (total === 0) return 'Темы этой игры готовятся.';
  if (now) return `${head} Сейчас: «${now.title}».`;
  return done === total ? `${head} Все темы пройдены.` : `${head} Уроки следующих тем готовятся.`;
});

const isChess = computed(() => game.value === 'chess');

/** Фигура в кружке (U+FE0E — текстовый вид символа, без эмодзи на iOS). */
const GLYPH: Readonly<Record<'now' | 'open' | 'soon' | 'exam', string>> = {
  now: '♞︎',
  open: '♟︎',
  soon: '♟︎',
  exam: '♚︎',
};

const STATE_TEXT: Readonly<Record<CourseNode['state'], string>> = {
  done: 'пройдено',
  now: 'сейчас',
  open: 'открыто',
  soon: 'урок готовится',
};

function stageCount(done: number, total: number, exam: StageExam | null): string {
  if (total === 0) return 'темы готовятся';
  const head = `${done} из ${total} ${plural(total, TOPIC_FORMS)}`;
  return exam?.status === 'passed' ? `${head} · экзамен сдан` : head;
}

/** Подпись под узлом экзамена: состояние словами, не только цветом. */
function examNote(exam: StageExam | null): string {
  if (!exam) return 'скоро';
  if (exam.status === 'passed') return exam.record ? `сдан: ${exam.record.score} из ${exam.record.size}` : 'сдан';
  if (exam.status === 'retake') return 'пересдача завтра';
  return '10 задач';
}
</script>

<template>
  <PageShell title="Карта курса" :lead="lead">
    <template #actions>
      <GameTabs :value="game" @select="selectGame" />
    </template>

    <p v-if="status === 'loading'" class="muted" role="status">Загружаем курс…</p>
    <EmptyState v-else-if="status === 'error'" title="Курс не открылся" :text="error" />

    <template v-else>
      <div v-for="c in map.circles" :key="c.n" class="circle">
        <p class="circle__label">Круг {{ c.n }}<template v-if="c.levels"> · уровни {{ c.levels }}</template></p>

        <section
          v-for="s in c.stages"
          :key="s.n"
          class="stage"
          :class="[`stage--${s.n}`, { 'stage--empty': s.nodes.length === 0 }]"
          :data-stage="s.n"
          :aria-labelledby="`stage-${c.n}-${s.n}`"
        >
          <div class="stage__head">
            <div>
              <div class="stage__n">Этап {{ s.n }}</div>
              <h2 :id="`stage-${c.n}-${s.n}`" class="stage__name">{{ s.name }}</h2>
            </div>
            <div class="stage__count">{{ stageCount(s.done, s.nodes.length, s.exam) }}</div>
          </div>

          <ul v-if="s.nodes.length" class="nodes">
            <li v-for="n in s.nodes" :key="n.id">
              <RouterLink
                v-if="n.lessonId"
                :to="`/lesson/${n.lessonId}`"
                class="node"
                :class="`node--${n.state}`"
                :data-topic="n.id"
                :data-lesson="n.lessonId"
                :aria-current="n.state === 'now' ? 'step' : undefined"
              >
                <span class="node__disc" aria-hidden="true">
                  <svg v-if="n.state === 'done'" width="36" height="36" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 21 8 8 15-17" /></svg>
                  <span v-else-if="isChess" class="node__glyph">{{ GLYPH[n.state] }}</span>
                  <span v-else class="node__dot" />
                </span>
                <span class="node__label">{{ n.title }}</span>
                <span class="sr-only">— {{ STATE_TEXT[n.state] }}</span>
              </RouterLink>
              <div v-else class="node node--soon" :data-topic="n.id">
                <span class="node__disc" aria-hidden="true">
                  <span v-if="isChess" class="node__glyph">{{ GLYPH.soon }}</span>
                  <span v-else class="node__dot" />
                </span>
                <span class="node__label">{{ n.title }}</span>
                <span class="node__note">готовится</span>
              </div>
            </li>
            <li>
              <RouterLink
                v-if="s.exam"
                :to="`/exam/${s.exam.id}`"
                class="node node--exam"
                :class="`node--exam-${s.exam.status}`"
                :data-exam="s.exam.id"
              >
                <span class="node__disc" aria-hidden="true">
                  <svg v-if="s.exam.status === 'passed'" width="36" height="36" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 21 8 8 15-17" /></svg>
                  <span v-else-if="isChess" class="node__glyph">{{ GLYPH.exam }}</span>
                  <span v-else class="node__dot" />
                </span>
                <span class="node__label">Экзамен</span>
                <span class="node__note">{{ examNote(s.exam) }}</span>
              </RouterLink>
              <div v-else class="node node--exam node--exam-none" data-exam>
                <span class="node__disc" aria-hidden="true">
                  <span v-if="isChess" class="node__glyph">{{ GLYPH.exam }}</span>
                  <span v-else class="node__dot" />
                </span>
                <span class="node__label">Экзамен</span>
                <span class="node__note">скоро</span>
                <span class="sr-only">: задачи для тем этапа ещё не собраны</span>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <div v-if="map.failed.length" class="failed">
        <h2 class="failed__title">Не прошли проверку движком</h2>
        <ul class="failed__list">
          <li v-for="f in map.failed" :key="f.lesson.id" :data-lesson="f.lesson.id">
            <span class="failed__name">{{ f.lesson.title }}</span>
            <span class="tag">Не прошёл проверку</span>
          </li>
        </ul>
        <RouterLink to="/report">Почему — в отчёте проверки</RouterLink>
      </div>
    </template>
  </PageShell>
</template>

<style scoped>
.muted {
  margin: 0;
  color: var(--c-ink-2);
}

.circle {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.circle__label {
  margin: 0;
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--c-ink-2);
}

/* Карточка этапа — Course.dc.html: белая, рамка 3px, скругление 24, цветная шапка */
.stage {
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  overflow: hidden;
}

.stage__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 16px;
  padding: 16px 24px;
  background: var(--stage-bg);
  color: var(--stage-ink);
}

/* Этап 0 — светло-фиолетовый (в макете этапов четыре); 1–4 — цвета макета */
.stage--0 {
  --stage-bg: var(--c-purple-soft);
  --stage-ink: var(--c-purple-edge);
}
.stage--1 {
  --stage-bg: var(--c-purple);
  --stage-ink: var(--c-purple-ink);
}
.stage--2 {
  --stage-bg: var(--c-blue);
  --stage-ink: var(--c-blue-ink);
}
.stage--3 {
  --stage-bg: var(--c-yellow);
  --stage-ink: var(--c-yellow-ink);
}
.stage--4 {
  --stage-bg: var(--c-green);
  --stage-ink: var(--c-green-ink);
}

.stage__n {
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.stage__name {
  margin: 0;
  font-size: 28px;
  font-weight: 900;
  line-height: 1.1;
}

.stage__count {
  font-size: 18px;
  font-weight: 900;
}

/* Свёрнутый этап (П-7): только шапка, пониже */
.stage--empty .stage__head {
  padding-block: 12px;
}
.stage--empty .stage__name {
  font-size: 22px;
}

/* Ряд кружков по центру (П-7) */
.nodes {
  margin: 0;
  padding: 24px;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 22px 12px;
}

.node {
  --disc: 72px;
  --disc-bg: var(--c-locked);
  --disc-edge: var(--c-locked-edge);
  --disc-ink: var(--c-locked-ink);
  width: 118px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  text-decoration: none;
  color: var(--c-ink-2);
  border-radius: var(--r-menu);
}

.node__disc {
  width: var(--disc);
  height: var(--disc);
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--disc-bg);
  box-shadow: 0 var(--edge-tile) 0 var(--disc-edge);
  color: var(--disc-ink);
}

.node__glyph {
  font-size: calc(var(--disc) / 2);
  line-height: 1;
  font-family: 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif;
}

.node__dot {
  width: 46%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentColor;
  box-shadow: inset 0 0 0 4px rgb(255 255 255 / 0.45);
}

.node__label {
  font-size: 15px;
  font-weight: 800;
  line-height: 1.2;
  /* Длинные слова на узком кружке телефона: перенос по слогам, в крайнем случае — где угодно */
  hyphens: auto;
  overflow-wrap: anywhere;
}

.node__note {
  margin-top: -10px;
  font-size: 13px;
  font-weight: 800;
  color: var(--c-locked-ink);
}

.node--done {
  --disc-bg: var(--c-green);
  --disc-edge: var(--c-green-edge);
  --disc-ink: var(--c-green-ink);
  color: var(--c-ink);
}

.node--now {
  --disc: 88px;
  --disc-bg: var(--c-yellow);
  --disc-edge: var(--c-yellow-edge);
  --disc-ink: var(--c-yellow-ink);
  color: var(--c-ink);
}

/* Открытая тема — не из макета: белый кружок с фиолетовой фигурой из тех же токенов */
.node--open {
  --disc-bg: var(--c-card);
  --disc-edge: var(--c-card-line);
  --disc-ink: var(--c-purple);
  color: var(--c-ink);
}
.node--open .node__disc {
  border: var(--line) solid var(--c-card-line);
  box-sizing: border-box;
}

.node--exam {
  --disc-bg: var(--c-dark);
  --disc-edge: var(--c-dark-edge);
  --disc-ink: var(--c-dark-ink);
  color: var(--c-ink);
}

.node--exam-passed {
  --disc-bg: var(--c-green);
  --disc-edge: var(--c-green-edge);
  --disc-ink: var(--c-green-ink);
}

/* Пересдача завтра и экзамен без задач — серые, как закрытая тема */
.node--exam-retake,
.node--exam-none {
  --disc-bg: var(--c-locked);
  --disc-edge: var(--c-locked-edge);
  --disc-ink: var(--c-locked-ink);
  color: var(--c-ink-2);
}

a.node:active .node__disc {
  transform: translateY(var(--edge-tile));
  box-shadow: none;
}

/* Уроки, не прошедшие проверку: служебный блок с пунктирной рамкой (DESIGN.md) */
.failed {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 22px;
  border: var(--line) dashed var(--c-dash);
  border-radius: var(--r-card);
  background: var(--c-card);
}

.failed__title {
  margin: 0;
  font-size: 20px;
}

.failed__list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.failed__list li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.failed__name {
  font-weight: 900;
}

.tag {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: var(--r-tag);
  font-size: var(--fs-small);
  font-weight: 900;
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}

/* Телефон: три кружка в ряд */
@media (max-width: 600px) {
  .stage__head {
    padding: 14px 18px;
  }

  .stage__name {
    font-size: 24px;
  }

  .stage__count {
    font-size: 16px;
  }

  .nodes {
    padding: 22px 12px;
    gap: 20px 8px;
  }

  .node {
    --disc: 64px;
    width: 96px;
    gap: 12px;
  }

  .node--now {
    --disc: 76px;
  }

  .node__label {
    font-size: 14px;
  }
}
</style>
