<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { STATUS_LABEL, type ShelfCard } from '../../library/shelf';

/** Карточка источника, как <article> в Library.dc.html: полоса «игра · вид», название, автор, «Взято», метка статуса. */
defineProps<{ card: ShelfCard }>();
</script>

<template>
  <article class="src" :class="`src--${card.game}`" :data-source="card.id">
    <div class="src__band">{{ card.band }}</div>
    <div class="src__body">
      <h3 class="src__title">{{ card.title }}</h3>
      <div class="src__author">{{ card.author }}</div>
      <p v-if="card.brief" class="src__text">Взято: {{ card.brief }}</p>
      <p v-if="card.terms" class="src__terms">Условия: {{ card.terms }}</p>

      <div v-if="card.lessons.length" class="src__lessons">
        <span class="src__lessons-label">Уроки:</span>
        <ul class="src__lesson-list" role="list">
          <li v-for="l in card.lessons" :key="l.id">
            <RouterLink :to="`/lesson/${l.id}`" class="src__lesson" :data-lesson="l.id">{{ l.title }}</RouterLink>
          </li>
        </ul>
      </div>

      <div class="src__foot">
        <span class="chip" :class="`chip--${card.status}`" data-testid="source-status">{{ STATUS_LABEL[card.status] }}</span>
        <span v-if="card.light === 'yellow'" class="chip chip--ideas" data-testid="source-ideas">Только идеи</span>
        <span v-else-if="card.light === 'red'" class="chip chip--red">Не берём</span>
        <a v-if="card.url" :href="card.url" target="_blank" rel="noopener noreferrer" class="src__link">Открыть источник</a>
      </div>
    </div>
  </article>
</template>

<style scoped>
.src {
  min-width: 0;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.src__band {
  padding: 10px 20px;
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* Цвет полосы по игре — как в макете; «Все игры» в макете нет, взят зелёный из палитры. */
.src--chess .src__band {
  background: var(--c-purple);
  color: var(--c-purple-ink);
}

.src--russian .src__band {
  background: var(--c-yellow);
  color: var(--c-yellow-ink);
}

.src--international .src__band {
  background: var(--c-dark);
  color: var(--c-card);
}

.src--all .src__band {
  background: var(--c-green);
  color: var(--c-green-ink);
}

.src__body {
  flex: 1;
  padding: 18px 20px 20px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.src__title {
  margin: 0;
  font-size: 22px;
  font-weight: 900;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.src__author {
  font-size: 15px;
  color: var(--c-ink-2);
}

.src__text,
.src__terms {
  margin: 0;
  font-size: 16px;
}

.src__terms {
  color: var(--c-ink-2);
}

.src__lessons {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 16px;
}

.src__lesson-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.src__lessons-label {
  color: var(--c-ink-2);
}

.src__lesson {
  font-weight: 800;
}

.src__foot {
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.chip {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--r-tag);
  font-size: var(--fs-small);
  font-weight: 900;
}

.chip--done,
.chip--connected {
  background: var(--c-green-soft);
  color: var(--c-green-deep);
}

.chip--reading,
.chip--ideas {
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
}

.chip--queued {
  background: var(--c-locked);
  color: var(--c-locked-soft-ink);
}

.chip--red {
  background: var(--c-coral-soft);
  color: var(--c-coral-deep);
}

.src__link {
  font-size: 16px;
  font-weight: 800;
  min-height: var(--tap);
  display: inline-flex;
  align-items: center;
}
</style>
