<script setup lang="ts">
import StatChips from './StatChips.vue';
</script>

<template>
  <!-- Компактная шапка (П-2): логотип и счётчики в одну строку, разделы — во вкладках снизу -->
  <header class="header">
    <div class="logo">Академия</div>
    <StatChips class="header__chips" compact />
  </header>
</template>

<style scoped>
.header {
  display: flex;
  align-items: center;
  gap: 10px 20px;
  padding: calc(10px + env(safe-area-inset-top)) calc(var(--page-pad) + env(safe-area-inset-right)) 10px
    calc(var(--page-pad) + env(safe-area-inset-left));
  background: var(--c-card);
  border-bottom: var(--line) solid var(--c-card-line);
}

.logo {
  font-weight: 900;
  font-size: 26px;
  color: var(--c-purple);
}

.header__chips {
  margin-left: auto;
  flex-wrap: nowrap;
}
</style>
