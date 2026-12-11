<script setup lang="ts">
import { RouterLink } from 'vue-router';
import AppIcon from './AppIcon.vue';
import { NAV_ITEMS } from '../lib/nav';
</script>

<template>
  <!-- Предложение П-1: нижняя панель вкладок. В макетах её нет — собрана из тех же токенов, что меню шапки. -->
  <nav aria-label="Разделы" class="tabbar">
    <RouterLink
      v-for="item in NAV_ITEMS"
      :key="item.name"
      :to="item.path"
      class="tab"
      active-class=""
      exact-active-class="tab--active"
    >
      <AppIcon :name="item.icon" :size="22" />
      <span class="tab__label">{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
  padding: 6px max(6px, env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) max(6px, env(safe-area-inset-left));
  background: var(--c-card);
  border-top: var(--line) solid var(--c-card-line);
}

.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: 52px;
  border-radius: var(--r-menu);
  text-decoration: none;
  color: var(--c-ink-2);
  font-weight: 800;
}

.tab__label {
  font-size: 12px;
  line-height: 1.1;
}

.tab--active {
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
}
</style>
