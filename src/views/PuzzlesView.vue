<script setup lang="ts">
import { RouterLink } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
</script>

<template>
  <PageShell title="Задачи">
    <EmptyState
      title="Задач пока нет"
      text="Первый набор — шахматные задачи из открытой базы Lichess. А пока можно проверить доску."
    >
      <RouterLink to="/board" class="btn btn--purple try">Проверить доску</RouterLink>
    </EmptyState>
  </PageShell>
</template>

<style scoped>
.try {
  margin-top: 16px;
}
</style>
