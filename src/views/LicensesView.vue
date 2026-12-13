<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import AppIcon from '../components/AppIcon.vue';
import PageShell from '../components/PageShell.vue';
import { CONTENT_CREDITS, DESIGN_CREDITS, NOT_SHIPPED, packageRole } from '../licenses/credits';
import { loadPackages, type ShippedPackage } from '../licenses/packages';
import CreditList from './licenses/CreditList.vue';

/**
 * Лицензии (M7, экран 3; 08 §9 п. 2). Макета нет — карточки и метки из DESIGN.md.
 * Задачи, уроки и оформление — из licenses/credits.ts; библиотеки — из licenses.json,
 * который пишет сборка по пакетам, реально попавшим в приложение. Полные тексты — LICENSES.txt.
 */
const packages = ref<ShippedPackage[]>([]);
const status = ref<'loading' | 'ready' | 'error'>('loading');
const error = ref('');

onMounted(async () => {
  try {
    packages.value = await loadPackages();
    status.value = 'ready';
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    status.value = 'error';
  }
});
</script>

<template>
  <PageShell title="Лицензии" lead="Что в приложении чужое и на каких условиях.">
    <template #actions>
      <RouterLink to="/settings" class="btn btn--white back" data-testid="licenses-back">
        <AppIcon name="back" :size="20" />
        Настройки
      </RouterLink>
    </template>

    <div class="columns">
      <div class="col">
        <section class="card" aria-labelledby="content-title" data-testid="licenses-content">
          <h2 id="content-title" class="card__title">Задачи и уроки</h2>
          <CreditList :credits="CONTENT_CREDITS" />
        </section>

        <section class="card" aria-labelledby="design-title" data-testid="licenses-design">
          <h2 id="design-title" class="card__title">Оформление</h2>
          <CreditList :credits="DESIGN_CREDITS" />
        </section>
      </div>

      <div class="col">
        <section class="card" aria-labelledby="libs-title" data-testid="licenses-libraries">
          <h2 id="libs-title" class="card__title">Программные библиотеки</h2>
          <p class="muted">Код этих пакетов входит в приложение. Все лицензии открытые, кода под GPL нет.</p>
          <p v-if="status === 'loading'" class="muted" role="status">Загружаем список…</p>
          <p v-else-if="status === 'error'" class="error" role="alert">
            Список библиотек не открылся: {{ error }}. Полные тексты лицензий — в файле ниже.
          </p>
          <ul v-else class="libs" role="list">
            <li v-for="p in packages" :key="`${p.name}@${p.version}`" class="lib" :data-package="p.name">
              <span class="lib__name">{{ p.name }} <span class="lib__version">{{ p.version }}</span></span>
              <span class="lib__license">{{ p.license }}</span>
              <span v-if="packageRole(p.name)" class="lib__role">{{ packageRole(p.name) }}</span>
            </li>
          </ul>
          <a class="btn btn--white file-link" href="./LICENSES.txt" target="_blank" rel="noopener" data-testid="licenses-full">
            Полные тексты лицензий
          </a>
        </section>

        <section class="card" aria-labelledby="outside-title" data-testid="licenses-outside">
          <h2 id="outside-title" class="card__title">Не входит в приложение</h2>
          <CreditList :credits="NOT_SHIPPED" />
        </section>
      </div>
    </div>
  </PageShell>
</template>

<style scoped>
.columns {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 24px;
}

.col {
  flex: 1 1 380px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.card__title {
  margin: 0;
  font-size: 24px;
}

.muted,
.error {
  margin: 0;
  font-size: 16px;
  color: var(--c-ink-2);
}

.error {
  padding: 12px 14px;
  border: var(--line) solid var(--c-coral-soft-line);
  border-radius: var(--r-menu);
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}

.libs {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
}

.lib {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 12px;
  padding: 10px 0;
  border-top: 2px solid var(--c-card-line);
}

.lib:first-child {
  border-top: 0;
  padding-top: 0;
}

.lib__name {
  font-weight: 900;
  overflow-wrap: anywhere;
}

.lib__version {
  font-weight: 700;
  color: var(--c-ink-2);
}

.lib__license {
  align-self: start;
  padding: 2px 10px;
  border-radius: var(--r-tag);
  background: var(--c-green-soft);
  color: var(--c-green-deep);
  font-size: 14px;
  font-weight: 900;
}

.lib__role {
  grid-column: 1 / -1;
  font-size: 15px;
  color: var(--c-ink-2);
}

.back,
.file-link {
  gap: 6px;
  margin-bottom: var(--edge-button);
}

.back {
  padding: 0 20px 0 14px;
}

.file-link {
  align-self: flex-start;
  padding: 0 20px;
}
</style>
