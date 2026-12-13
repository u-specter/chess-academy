<script setup lang="ts">
import { onMounted, ref } from 'vue';
import ProgressFile from '../../components/ProgressFile.vue';
import { progressStore, refreshStats } from '../../lib/progress';
import { dayKey, getClockOffset, now, setClockOffset } from '../../progress/clock';
import { isDue } from '../../progress/revanche';
import type { GameId } from '../../puzzles/types';

/** Служебные инструменты прогресса: сводка, сдвиг даты для проверки реванша, экспорт и импорт файлом. */
const GAMES: readonly { id: GameId; label: string }[] = [
  { id: 'chess', label: 'Шахматы' },
  { id: 'russian', label: 'Русские шашки' },
  { id: 'international', label: 'Международные' },
];

const offset = ref(getClockOffset());
const today = ref(dayKey(now()));
const attempts = ref(0);
const active = ref(0);
const due = ref(0);
const ratings = ref<Record<string, number>>({});
const error = ref('');

async function refresh(): Promise<void> {
  error.value = '';
  try {
    const store = await progressStore();
    const [list, cards] = await Promise.all([store.attempts(), store.cards()]);
    const at = now();
    attempts.value = list.length;
    active.value = cards.filter((c) => c.status === 'active').length;
    due.value = cards.filter((c) => isDue(c, at)).length;
    const entries = await Promise.all(GAMES.map(async (g) => [g.id, Math.round((await store.rating(g.id)).rating)] as const));
    ratings.value = Object.fromEntries(entries);
    today.value = dayKey(at);
    offset.value = getClockOffset();
    await refreshStats();
  } catch (e) {
    error.value = `Прогресс недоступен: ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function shift(days: number): Promise<void> {
  error.value = '';
  setClockOffset(days === 0 ? 0 : getClockOffset() + days);
  await refresh();
}

onMounted(refresh);
</script>

<template>
  <section class="card" aria-labelledby="progress-title">
    <h2 id="progress-title" class="title">Прогресс</h2>
    <dl class="rows">
      <dt>Попыток</dt>
      <dd data-testid="attempts">{{ attempts }}</dd>
      <dt>В реванше / на сегодня</dt>
      <dd data-testid="revanche">{{ active }} / {{ due }}</dd>
      <template v-for="g in GAMES" :key="g.id">
        <dt>Скрытый рейтинг: {{ g.label }}</dt>
        <dd>{{ ratings[g.id] ?? '—' }}</dd>
      </template>
    </dl>

    <h3 class="sub">Дата для проверки реванша</h3>
    <p class="muted">
      Сегодня для приложения: <strong data-testid="today">{{ today }}</strong>
      <template v-if="offset"> (сдвиг {{ offset > 0 ? '+' : '' }}{{ offset }} дн.)</template>
    </p>
    <div class="actions">
      <button type="button" class="btn btn--white" @click="shift(-1)">−1 день</button>
      <button type="button" class="btn btn--purple" data-testid="plus-day" @click="shift(1)">+1 день</button>
      <button type="button" class="btn btn--white" :disabled="!offset" @click="shift(0)">Сбросить</button>
    </div>

    <h3 class="sub">Файл прогресса</h3>
    <p class="muted">На iPhone данные в браузере можно потерять. Сохраняйте файл время от времени.</p>
    <ProgressFile @imported="refresh" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 22px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.title,
.sub {
  margin: 0;
}

.title {
  font-size: 24px;
}

.sub {
  margin-top: 6px;
  font-size: 18px;
}

.rows {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px 16px;
  margin: 0;
}

.rows dt {
  color: var(--c-ink-2);
}

.rows dd {
  margin: 0;
  font-weight: 900;
  text-align: right;
}

.muted {
  margin: 0;
  color: var(--c-ink-2);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.actions .btn {
  padding: 0 18px;
}

.error {
  margin: 0;
  padding: 12px 14px;
  border: var(--line) solid var(--c-coral-soft-line);
  border-radius: var(--r-menu);
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}
</style>
