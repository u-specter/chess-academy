<script setup lang="ts">
/** Контейнер страницы: max-width 1120px и отступы как в <main> макетов. */
defineProps<{ title: string }>();
</script>

<template>
  <main class="page">
    <div v-if="$slots.actions" class="page__head">
      <h1 class="page__title">{{ title }}</h1>
      <slot name="actions" />
    </div>
    <h1 v-else class="page__title">{{ title }}</h1>
    <slot />
  </main>
</template>

<style scoped>
.page {
  max-width: var(--page-max);
  margin: 0 auto;
  padding: 32px var(--page-pad) 72px;
  padding-left: calc(var(--page-pad) + env(safe-area-inset-left));
  padding-right: calc(var(--page-pad) + env(safe-area-inset-right));
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px 24px;
}

.page__title {
  margin: 0;
  font-size: clamp(34px, 5vw, 46px);
  line-height: 1.1;
}
</style>
