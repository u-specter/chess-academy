<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import ProgressTools from './service/ProgressTools.vue';
import { isStandalone, readStorageStatus, requestPersist, type StorageStatus } from '../lib/storage';

const status = ref<StorageStatus | null>(null);
const standalone = ref(false);
const swActive = ref(false);
const error = ref('');
const version = __APP_VERSION__;

async function refresh(): Promise<void> {
  try {
    status.value = await readStorageStatus();
    standalone.value = isStandalone();
    swActive.value = Boolean(navigator.serviceWorker?.controller);
    error.value = '';
  } catch (e) {
    error.value = `Не удалось прочитать состояние: ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function askPersist(): Promise<void> {
  try {
    await requestPersist();
  } catch (e) {
    error.value = `Браузер отказал: ${e instanceof Error ? e.message : String(e)}`;
  }
  await refresh();
}

function mb(bytes: number | null): string {
  return bytes === null ? '—' : `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

function yesNo(v: boolean | null): string {
  return v === null ? 'нет данных' : v ? 'да' : 'нет';
}

onMounted(refresh);
</script>

<template>
  <PageShell title="Служебное">
    <section class="card">
      <dl class="rows">
        <dt>Версия</dt>
        <dd>{{ version }}</dd>
        <dt>Открыто как приложение</dt>
        <dd>{{ yesNo(standalone) }}</dd>
        <dt>Офлайн-режим (service worker)</dt>
        <dd>{{ swActive ? 'работает' : 'ещё не активен' }}</dd>
        <dt>Данные защищены от удаления</dt>
        <dd>{{ status?.supported ? yesNo(status.persisted) : 'браузер не поддерживает' }}</dd>
        <dt>Занято / доступно</dt>
        <dd>{{ mb(status?.usageBytes ?? null) }} / {{ mb(status?.quotaBytes ?? null) }}</dd>
      </dl>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button
        v-if="status?.supported && !status.persisted"
        type="button"
        class="btn btn--green"
        @click="askPersist"
      >
        Защитить данные
      </button>
    </section>
    <ProgressTools />
    <p class="licenses">
      <RouterLink to="/report">Отчёт проверки контента</RouterLink>
      ·
      <RouterLink to="/welcome">Пройти знакомство заново</RouterLink>
      ·
      <a href="./LICENSES.txt" target="_blank" rel="noopener">Лицензии и источники</a>
    </p>
  </PageShell>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 22px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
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

.licenses {
  margin: 0;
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
