<script setup lang="ts">
import { RouterLink } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import EmptyState from '../components/EmptyState.vue';
</script>

<template>
  <PageShell title="Прогресс">
    <EmptyState title="Пока нечего считать" text="Серия дней, очки, решённые задачи и слабые места появятся после первых занятий." />
    <!-- Экрана настроек пока нет (07 Q3): выбор игр и цели меняется повтором знакомства -->
    <p class="settings">
      Игры, уровень и цель недели — <RouterLink to="/welcome" data-testid="welcome-again">пройти знакомство заново</RouterLink>.
    </p>
  </PageShell>
</template>

<style scoped>
.settings {
  margin: 0;
  font-size: 16px;
  color: var(--c-ink-2);
}
</style>
