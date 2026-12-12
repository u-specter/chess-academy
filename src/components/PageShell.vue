<script setup lang="ts">
/** Контейнер страницы: max-width 1120px и отступы как в <main> макетов. `lead` — строка под заголовком (Course.dc.html). */
defineProps<{ title: string; lead?: string }>();
</script>

<template>
  <main class="page">
    <div v-if="$slots.actions" class="page__head">
      <div>
        <h1 class="page__title">{{ title }}</h1>
        <p v-if="lead" class="page__lead">{{ lead }}</p>
      </div>
      <slot name="actions" />
    </div>
    <div v-else>
      <h1 class="page__title">{{ title }}</h1>
      <p v-if="lead" class="page__lead">{{ lead }}</p>
    </div>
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

.page__lead {
  margin: 4px 0 0;
  color: var(--c-ink-2);
  font-size: 18px;
}
</style>
