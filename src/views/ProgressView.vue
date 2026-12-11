<script setup lang="ts">
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
</script>

<template>
  <PageShell title="Прогресс">
    <EmptyState title="Пока нечего считать" text="Серия дней, очки, решённые задачи и слабые места появятся после первых занятий." />
  </PageShell>
</template>
