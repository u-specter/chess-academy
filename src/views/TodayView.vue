<script setup lang="ts">
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
</script>

<template>
  <PageShell title="Сегодня">
    <EmptyState title="Здесь будет твой путь" text="Текущая тема, задачи дня и реванш по ошибкам появятся, когда в курсе будут первые уроки." />
  </PageShell>
</template>
