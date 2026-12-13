<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import PageShell from '../components/PageShell.vue';
import { loadCatalog, loadSources } from '../lessons/catalog';
import { shelfCards, type ShelfCard } from '../library/shelf';
import { plural } from '../lib/plural';
import SourceCard from './library/SourceCard.vue';

/**
 * Библиотека (M8): каталог источников, по которым собран курс. Макет — Library.dc.html.
 * Панели «Задание агенту» нет: по решению владельца (PLAN, «Решения владельца» п. 3) контент
 * собирается в сессиях разработки, а в приложении только список источников.
 */
const cards = ref<ShelfCard[]>([]);
const status = ref<'loading' | 'ready' | 'error'>('loading');
const error = ref('');

onMounted(async () => {
  try {
    const [sources, catalog] = await Promise.all([loadSources(), loadCatalog()]);
    cards.value = shelfCards(sources, catalog);
    status.value = 'ready';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    status.value = 'error';
  }
});
</script>

<template>
  <PageShell
    title="Библиотека"
    lead="Книги, сайты и базы, по которым собран курс. У каждого урока видно, откуда он взят."
  >
    <section class="shelf" aria-labelledby="shelf-title" data-testid="library-shelf">
      <div class="shelf__head">
        <h2 id="shelf-title" class="shelf__title">Источники</h2>
        <span v-if="status === 'ready'" class="shelf__count">
          {{ cards.length }} {{ plural(cards.length, ['источник', 'источника', 'источников']) }}
        </span>
      </div>

      <p v-if="status === 'loading'" class="muted" role="status">Загружаем список…</p>
      <p v-else-if="status === 'error'" class="error" role="alert" data-testid="library-error">
        Список источников не открылся: {{ error }}.
      </p>
      <p v-else-if="cards.length === 0" class="muted">Источников пока нет.</p>
      <div v-else class="shelf__grid">
        <SourceCard v-for="c in cards" :key="c.id" :card="c" />
      </div>
    </section>

    <p class="foot">
      Новые уроки попадают в курс только после вашей проверки. Условия использования —
      <RouterLink to="/licenses" data-testid="library-licenses">в «Лицензиях»</RouterLink>.
    </p>
  </PageShell>
</template>

<style scoped>
.shelf {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.shelf__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
}

.shelf__title {
  margin: 0;
  font-size: 26px;
  font-weight: 900;
}

.shelf__count,
.muted {
  font-size: 15px;
  color: var(--c-ink-2);
}

.muted,
.error,
.foot {
  margin: 0;
}

.error {
  color: var(--c-coral-deep);
}

.shelf__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 18px;
}

.foot {
  font-size: 16px;
  color: var(--c-ink-2);
}

.foot a {
  font-weight: 800;
}
</style>
