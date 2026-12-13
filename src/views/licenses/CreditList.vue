<script setup lang="ts">
import type { Credit } from '../../licenses/credits';

/** Список «что, чьё, на каких условиях» — карточки строк, как в Библиотеке макетов: заголовок 900, условия меткой. */
defineProps<{ credits: readonly Credit[] }>();
</script>

<template>
  <ul class="credits" role="list">
    <li v-for="c in credits" :key="c.id" class="credit" :data-credit="c.id">
      <div class="credit__head">
        <h3 class="credit__title">{{ c.title }}</h3>
        <span class="credit__terms">{{ c.terms }}</span>
      </div>
      <p class="credit__who">{{ c.who }}</p>
      <p class="credit__note">{{ c.note }}</p>
      <p v-if="c.links.length" class="credit__links">
        <a v-for="l in c.links" :key="l.url" :href="l.url" target="_blank" rel="noopener noreferrer">{{ l.label }}</a>
      </p>
    </li>
  </ul>
</template>

<style scoped>
.credits {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.credit {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-button);
}

.credit__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
}

.credit__title {
  margin: 0;
  font-size: 18px;
}

.credit__terms {
  padding: 3px 10px;
  border-radius: var(--r-tag);
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
  font-size: 14px;
  font-weight: 900;
}

.credit__who,
.credit__note,
.credit__links {
  margin: 0;
}

.credit__who {
  font-weight: 800;
}

.credit__note {
  color: var(--c-ink-2);
  font-size: 16px;
}

.credit__links {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  font-size: 16px;
}

.credit__links a {
  font-weight: 800;
}
</style>
