<script setup lang="ts">
/** Пустой блок: пунктирная рамка 3px #B9C2E0 — так DESIGN.md велит оформлять «пустые» и служебные блоки. */
defineProps<{ title: string; text: string }>();
</script>

<template>
  <div class="empty">
    <h2 class="empty__title">{{ title }}</h2>
    <p class="empty__text">{{ text }}</p>
    <slot />
  </div>
</template>

<style scoped>
.empty {
  padding: 24px 22px;
  border: var(--line) dashed var(--c-dash);
  border-radius: var(--r-card);
  background: var(--c-card);
}

.empty__title {
  margin: 0 0 6px;
  font-size: 22px;
  line-height: 1.2;
}

.empty__text {
  margin: 0;
  color: var(--c-ink-2);
}
</style>
