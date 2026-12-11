<script setup lang="ts">
import { onMounted, ref } from 'vue';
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
const message = ref('');
const error = ref('');

async function refresh(): Promise<void> {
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

function clearNotes(): void {
  message.value = '';
  error.value = '';
}

async function shift(days: number): Promise<void> {
  clearNotes();
  setClockOffset(days === 0 ? 0 : getClockOffset() + days);
  await refresh();
}

async function exportFile(): Promise<void> {
  clearNotes();
  try {
    const store = await progressStore();
    const data = await store.exportFile();
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `academy-progress-${dayKey(now())}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    message.value = 'Файл прогресса сохранён.';
  } catch (e) {
    error.value = `Не удалось сохранить: ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function importFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  clearNotes();
  if (!window.confirm('Текущий прогресс будет заменён прогрессом из файла. Продолжить?')) return;
  try {
    const data: unknown = JSON.parse(await file.text());
    const store = await progressStore();
    await store.importFile(data);
    message.value = 'Прогресс загружен из файла.';
    error.value = '';
    await refresh();
  } catch (e) {
    error.value = e instanceof SyntaxError ? 'Это не файл прогресса: не JSON.' : e instanceof Error ? e.message : String(e);
  }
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
    <div class="actions">
      <button type="button" class="btn btn--green" @click="exportFile">Сохранить в файл</button>
      <label class="btn btn--white file">
        Загрузить из файла
        <input type="file" accept="application/json,.json" @change="importFile" />
      </label>
    </div>
    <p v-if="message" class="ok" role="status">{{ message }}</p>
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

.file input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.file {
  position: relative;
  cursor: pointer;
}

/* Поле выбора файла спрятано — видимый фокус рисуем на подписи, как :focus-visible в base.css */
.file:focus-within {
  outline: 3px solid var(--c-purple);
  outline-offset: 2px;
}

.ok {
  margin: 0;
  color: var(--c-green-deep);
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
