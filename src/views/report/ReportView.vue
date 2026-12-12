<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import PageShell from '../../components/PageShell.vue';
import EmptyState from '../../components/EmptyState.vue';
import type { ValidationStatus } from '../../content/types';
import { loadReportData, STATUS_TEXT, type ReportData } from './report-data';
import ReportStep from './ReportStep.vue';

/** Служебная страница «Отчёт проверки» (M4): каждая позиция нарисована, рядом вердикт и причина. */
type Filter = 'all' | 'failed' | 'unverifiable';

const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'failed', label: 'Не прошли' },
  { id: 'unverifiable', label: 'Не проверено' },
];

const data = shallowRef<ReportData | null>(null);
const error = ref('');
const filter = ref<Filter>('all');

onMounted(async () => {
  try {
    data.value = await loadReportData();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
});

const counts = computed(() => {
  const items = data.value?.report?.items ?? [];
  const by = (s: ValidationStatus) => items.filter((i) => i.status === s).length;
  return { total: items.length, passed: by('passed'), failed: by('failed'), unverifiable: by('unverifiable') };
});

const groups = computed(() =>
  (data.value?.groups ?? [])
    .map((g) => ({ ...g, items: filter.value === 'all' ? g.items : g.items.filter((i) => i.status === filter.value) }))
    .filter((g) => g.items.length > 0 || (filter.value === 'failed' && g.v5Note)),
);

function ruDate(iso: string | undefined): string {
  return iso ? new Date(iso).toLocaleString('ru-RU', { dateStyle: 'long', timeStyle: 'short' }) : '';
}

const checkedAt = computed(() => ruDate(data.value?.report?.checkedAt));
</script>

<template>
  <PageShell title="Отчёт проверки">
    <p v-if="error" class="error" role="alert">Отчёт не открылся: {{ error }}</p>
    <p v-else-if="!data" class="muted" role="status">Загружаем отчёт…</p>
    <EmptyState
      v-else-if="!data.report"
      title="Отчёта ещё нет"
      text="Валидатор запускается на компьютере владельца: npm run validate:content."
    />

    <template v-else>
      <section class="summary" aria-label="Сводка">
        <div class="tile"><span class="tile__num" data-testid="total">{{ counts.total }}</span>позиций</div>
        <div class="tile tile--passed"><span class="tile__num" data-testid="passed">{{ counts.passed }}</span>прошли</div>
        <div class="tile tile--failed"><span class="tile__num" data-testid="failed">{{ counts.failed }}</span>не прошли</div>
        <div class="tile tile--unverifiable"><span class="tile__num">{{ counts.unverifiable }}</span>не проверено</div>
      </section>
      <p class="muted">Проверено: {{ checkedAt }}.</p>
      <details class="tools">
        <summary>Инструменты проверки ({{ data.report.tools.length }})</summary>
        <ul>
          <li v-for="t in data.report.tools" :key="t">{{ t }}</li>
        </ul>
      </details>

      <div class="filters" role="group" aria-label="Показать">
        <button
          v-for="f in FILTERS"
          :key="f.id"
          type="button"
          class="mode-btn"
          :aria-pressed="f.id === filter"
          @click="filter = f.id"
        >
          {{ f.label }}
        </button>
      </div>

      <section v-for="g in groups" :key="g.id" class="lesson" :data-lesson="g.id">
        <div class="lesson__head">
          <h2 class="lesson__title">{{ g.title }}</h2>
          <span class="badge" :class="`badge--${g.status}`">{{ STATUS_TEXT[g.status] }}</span>
          <span class="muted">{{ g.id }} · {{ g.lessonStatus === 'approved' ? 'в курсе' : 'черновик' }}</span>
        </div>
        <p v-if="g.v5Note" class="v5">Лицензия и происхождение: {{ g.v5Note }}</p>
        <ReportStep v-for="item in g.items" :key="item.ref" :item="item" />
      </section>
      <p v-if="groups.length === 0" class="muted">Под этот фильтр ничего не попало.</p>
    </template>

    <section v-if="data?.pack" class="pack" aria-labelledby="pack-title">
      <h2 id="pack-title" class="lesson__title">Шахматные задачи Lichess</h2>
      <p class="muted">
        Проверено движком: {{ data.pack.total }}, без замечаний: {{ data.pack.passed }}. {{ data.pack.engine }}, {{ ruDate(data.pack.checkedAt) }}.
      </p>
      <ul v-if="data.pack.removed.length" class="pack__list">
        <li v-for="r in data.pack.removed" :key="r.id">
          <a :href="`https://lichess.org/training/${r.id.replace('lichess:', '')}`" target="_blank" rel="noopener">{{ r.id }}</a>
          — {{ r.note }}
        </li>
      </ul>
    </section>
  </PageShell>
</template>

<style scoped>
.summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 12px;
}

.tile {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 16px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  color: var(--c-ink-2);
  font-weight: 800;
}

.tile__num {
  font-size: 32px;
  font-weight: 900;
  color: var(--c-ink);
}

.tile--passed .tile__num {
  color: var(--c-green-deep);
}

.tile--failed .tile__num {
  color: var(--c-coral-ink);
}

.tile--unverifiable .tile__num {
  color: var(--c-yellow-soft-ink);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mode-btn {
  min-height: var(--tap);
  padding: 0 14px;
  border: 0;
  border-radius: var(--r-menu);
  background: transparent;
  color: var(--c-ink-2);
  font-weight: 800;
  cursor: pointer;
}

.mode-btn[aria-pressed='true'] {
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
}

.lesson {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.lesson__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.lesson__title {
  margin: 0;
  font-size: 26px;
  line-height: 1.15;
}

.badge {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: var(--r-tag);
  font-size: var(--fs-small);
  font-weight: 900;
}

.badge--passed {
  background: var(--c-green-soft);
  color: var(--c-green-deep);
}

.badge--failed {
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}

.badge--unverifiable {
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
}

.badge--pending {
  background: var(--c-locked);
  color: var(--c-ink-2);
}

.v5 {
  margin: 0;
  padding: 12px 14px;
  border-radius: var(--r-menu);
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}

.tools {
  color: var(--c-ink-2);
}

.tools summary {
  /* list-item оставляет стандартный треугольник раскрытия; высота — под палец */
  display: list-item;
  padding: 10px 0;
  cursor: pointer;
  font-weight: 800;
}

.tools ul {
  margin: 0;
  padding-left: 20px;
}

.pack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.pack__list {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.muted {
  margin: 0;
  color: var(--c-ink-2);
}

.error {
  margin: 0;
  color: var(--c-coral-ink);
}
</style>
