<script setup lang="ts">
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
</script>

<template>
  <PageShell title="Задачи">
    <EmptyState title="Задач пока нет" text="Первый набор — шахматные задачи из открытой базы Lichess — появится вместе с доской." />
  </PageShell>
</template>
