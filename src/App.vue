<script setup lang="ts">
import { RouterView, useRoute } from 'vue-router';
import AppHeader from './components/AppHeader.vue';
import TabBar from './components/TabBar.vue';
import UpdateBanner from './components/UpdateBanner.vue';
import { computed, onMounted } from 'vue';
import { refreshStats } from './lib/progress';

const route = useRoute();
/** «Фокус-режим» (урок): без нижних вкладок и без места под них. */
const focus = computed(() => route.meta.focus === true);

// Если хранилище недоступно, в шапке остаются нули; саму ошибку показывает экран «Задачи».
onMounted(() => {
  refreshStats().catch(() => undefined);
});
</script>

<template>
  <!-- Навигация — вариант П-1/П-2, выбран владельцем 2026-12-11: компактная шапка и вкладки снизу -->
  <div class="app" :class="{ 'app--focus': focus }">
    <AppHeader />
    <RouterView />
    <TabBar v-if="!focus" />
    <UpdateBanner />
  </div>
</template>

<style scoped>
.app {
  --bottom-offset: 70px;
  min-height: 100vh;
  min-height: 100dvh;
  /* Место под нижнюю панель, чтобы она не закрывала конец страницы */
  padding-bottom: calc(70px + env(safe-area-inset-bottom));
}

.app--focus {
  --bottom-offset: 84px;
  padding-bottom: 0;
}
</style>
