<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { RouterLink } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
import { GAME_TITLE, loadCatalog, type CatalogLesson } from '../lessons/catalog';
import { progressStore } from '../lib/progress';
import type { GameId } from '../puzzles/types';

/**
 * Курс. Карта этапов и тем — веха M6. До неё здесь список готовых уроков:
 * черновики, которые прошли проверку движком и ждут проверки владельца.
 */
const catalog = shallowRef<readonly CatalogLesson[]>([]);
const done = ref<Record<string, number>>({});
const status = ref<'loading' | 'ready' | 'error'>('loading');
const error = ref('');

onMounted(async () => {
  try {
    catalog.value = await loadCatalog();
    done.value = await (await progressStore()).lessons().catch(() => ({}));
    status.value = 'ready';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    status.value = 'error';
  }
});

const GAMES: readonly GameId[] = ['chess', 'russian', 'international'];

const groups = computed(() =>
  GAMES.map((game) => ({ game, title: GAME_TITLE[game], items: catalog.value.filter((c) => c.lesson.game === game) })).filter(
    (g) => g.items.length > 0,
  ),
);

function badge(c: CatalogLesson): { text: string; kind: 'done' | 'draft' | 'failed' } {
  if (!c.verified) return { text: 'Не прошёл проверку', kind: 'failed' };
  if (c.lesson.id in done.value) return { text: 'Пройден', kind: 'done' };
  return { text: c.lesson.status === 'draft' ? 'Черновик' : 'Новый', kind: 'draft' };
}
</script>

<template>
  <PageShell title="Курс">
    <p class="intro">
      Карта курса — этапы, темы и экзамены — появится в следующей вехе. Пока здесь уроки, которые прошли проверку движком и
      ждут вашей проверки.
    </p>

    <p v-if="status === 'loading'" class="muted" role="status">Загружаем уроки…</p>
    <EmptyState v-else-if="status === 'error'" title="Уроки не открылись" :text="error" />

    <section v-for="g in groups" v-else :key="g.game" class="group" :aria-labelledby="`group-${g.game}`">
      <h2 :id="`group-${g.game}`" class="group__title">{{ g.title }}</h2>
      <ul class="list">
        <li v-for="c in g.items" :key="c.lesson.id">
          <RouterLink v-if="c.verified" :to="`/lesson/${c.lesson.id}`" class="lesson-card" :data-lesson="c.lesson.id">
            <span class="lesson-card__topic">{{ c.topic?.title ?? c.lesson.topic }}</span>
            <span class="lesson-card__title">{{ c.lesson.title }}</span>
            <span class="lesson-card__meta">
              <span class="tag" :class="`tag--${badge(c).kind}`">{{ badge(c).text }}</span>
              <span>{{ c.lesson.steps.length }} шагов</span>
            </span>
          </RouterLink>
          <div v-else class="lesson-card lesson-card--locked" :data-lesson="c.lesson.id">
            <span class="lesson-card__topic">{{ c.topic?.title ?? c.lesson.topic }}</span>
            <span class="lesson-card__title">{{ c.lesson.title }}</span>
            <span class="lesson-card__meta">
              <span class="tag tag--failed">{{ badge(c).text }}</span>
              <RouterLink to="/report">Почему — в отчёте проверки</RouterLink>
            </span>
          </div>
        </li>
      </ul>
    </section>
  </PageShell>
</template>

<style scoped>
.intro {
  margin: 0;
  max-width: 720px;
  font-size: 18px;
  color: var(--c-ink-2);
}

.muted {
  margin: 0;
  color: var(--c-ink-2);
}

.group {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.group__title {
  margin: 0;
  font-size: 26px;
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.lesson-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 100%;
  box-sizing: border-box;
  padding: 18px 20px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  box-shadow: 0 var(--edge-tile) 0 var(--c-card-line);
  color: var(--c-ink);
  text-decoration: none;
}

.lesson-card--locked {
  background: var(--c-locked);
  border-color: var(--c-locked-edge);
  box-shadow: none;
  color: var(--c-locked-ink);
}

.lesson-card__topic {
  font-size: 15px;
  color: var(--c-ink-2);
}

.lesson-card__title {
  font-size: 21px;
  font-weight: 900;
  line-height: 1.2;
}

.lesson-card__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-top: 4px;
  font-size: 15px;
  color: var(--c-ink-2);
}

.tag {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: var(--r-tag);
  font-size: var(--fs-small);
  font-weight: 900;
}

.tag--draft {
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
}

.tag--done {
  background: var(--c-green-soft);
  color: var(--c-green-ink);
}

.tag--failed {
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}
</style>
