<script setup lang="ts">
import { useRegisterSW } from 'virtual:pwa-register/vue';
import { isStandalone, requestPersist } from '../lib/storage';

/**
 * Новая версия не включается сама посреди урока: показываем предложение обновиться.
 * Заодно в установленном приложении просим браузер не вытеснять данные.
 */
const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: true,
  onRegisteredSW() {
    if (isStandalone()) void requestPersist().catch(() => undefined);
  },
  onRegisterError(error: unknown) {
    console.error('Service worker не зарегистрирован', error);
  },
});

function later(): void {
  needRefresh.value = false;
}
</script>

<template>
  <div v-if="needRefresh" class="update" role="status">
    <span class="update__text">Есть новая версия</span>
    <div class="update__actions">
      <button type="button" class="btn btn--white" @click="later">Позже</button>
      <button type="button" class="btn btn--green" @click="updateServiceWorker(true)">Обновить</button>
    </div>
  </div>
</template>

<style scoped>
.update {
  position: fixed;
  left: 12px;
  right: 12px;
  bottom: calc(12px + var(--bottom-offset, 0px) + env(safe-area-inset-bottom));
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 560px;
  margin: 0 auto;
  padding: 14px 16px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  box-shadow: 0 var(--edge-tile) 0 var(--c-card-line);
}

.update__text {
  font-weight: 900;
}

.update__actions {
  display: flex;
  gap: 8px;
}

.update__actions .btn {
  min-height: var(--tap);
  padding: 0 16px;
}
</style>
