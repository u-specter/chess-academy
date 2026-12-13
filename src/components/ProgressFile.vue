<script setup lang="ts">
import { ref } from 'vue';
import { progressStore } from '../lib/progress';
import { dayKey, now } from '../progress/clock';

/**
 * Файл прогресса: сохранить в файл и загрузить из файла (Q3, 09 §3.2 — в WebKit данные можно потерять).
 * Общий для настроек и служебной страницы. После загрузки сообщает родителю — тот перечитывает свои данные.
 */
const emit = defineEmits<{ imported: [] }>();

const message = ref('');
const error = ref('');

function clearNotes(): void {
  message.value = '';
  error.value = '';
}

async function exportFile(): Promise<void> {
  clearNotes();
  try {
    const data = await (await progressStore()).exportFile();
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `academy-progress-${dayKey(now())}.json`;
    link.click();
    // Safari отменяет загрузку, если ссылку отозвать сразу
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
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
    await (await progressStore()).importFile(data);
    message.value = 'Прогресс загружен из файла.';
    emit('imported');
  } catch (e) {
    error.value = e instanceof SyntaxError ? 'Это не файл прогресса: не JSON.' : e instanceof Error ? e.message : String(e);
  }
}
</script>

<template>
  <div class="file-tools">
    <div class="actions">
      <button type="button" class="btn btn--green" data-testid="export-file" @click="exportFile">Сохранить в файл</button>
      <label class="btn btn--white file">
        Загрузить из файла
        <input type="file" accept="application/json,.json" @change="importFile" />
      </label>
    </div>
    <p v-if="message" class="ok" role="status">{{ message }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.file-tools {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: var(--edge-button);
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
