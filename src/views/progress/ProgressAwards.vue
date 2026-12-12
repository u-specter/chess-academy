<script setup lang="ts">
/** «Награды» (Progress.dc.html): полученные цветные и первыми, закрытые серые. Список — по умолчанию (Q21). */
import { computed } from 'vue';
import type { Award, AwardIcon } from '../../progress/awards';

const props = defineProps<{ awards: readonly Award[] }>();

const ordered = computed(() => [...props.awards.filter((a) => a.earned), ...props.awards.filter((a) => !a.earned)]);

/** Фигуры — символами Unicode, как на макете; ︎ — текстовое начертание, не эмодзи. */
const GLYPH: Readonly<Partial<Record<AwardIcon, string>>> = {
  pawn: '♟︎',
  bishop: '♝︎',
  rook: '♜︎',
  queen: '♛︎',
  king: '♚︎',
};
</script>

<template>
  <section class="awards" aria-labelledby="awards-title" data-testid="progress-awards">
    <h2 id="awards-title" class="title">Награды</h2>
    <!-- role="list": Safari не объявляет список без маркеров списком -->
    <ul class="list" role="list">
      <li v-for="a in ordered" :key="a.id" class="award" :data-award="a.id" :data-earned="a.earned" :data-color="a.color">
        <div class="award__disc" aria-hidden="true">
          <span v-if="GLYPH[a.icon]" class="award__glyph">{{ GLYPH[a.icon] }}</span>
          <svg v-else-if="a.icon === 'flame'" width="40" height="48" viewBox="0 0 18 22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round">
            <path d="M9 1.5c.5 4-4.5 6-4.5 11a4.5 4.5 0 0 0 9 0c0-2-1-3-1.5-4.5 0 2-1.5 2.5-2 2.5C10.5 8 11 4.5 9 1.5Z" />
          </svg>
          <svg v-else width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
            <path d="m9 21 8 8 15-17" />
          </svg>
        </div>
        <div class="award__title">
          {{ a.title }}<span class="sr-only">{{ a.earned ? ' — получена' : ' — ещё не получена' }}</span>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.awards {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.title {
  margin: 0;
  font-size: 26px;
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  gap: 24px 28px;
}

.award {
  width: 130px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
}

.award__disc {
  width: 88px;
  height: 88px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--c-locked);
  box-shadow: 0 var(--edge-tile) 0 var(--c-locked-edge);
  color: var(--c-locked-ink);
}

.award[data-earned='true'][data-color='yellow'] .award__disc {
  background: var(--c-yellow);
  box-shadow: 0 var(--edge-tile) 0 var(--c-yellow-edge);
  color: var(--c-yellow-ink);
}

.award[data-earned='true'][data-color='orange'] .award__disc {
  background: var(--c-orange);
  box-shadow: 0 var(--edge-tile) 0 var(--c-orange-edge);
  color: var(--c-orange-ink);
}

.award__glyph {
  font-size: 50px;
  line-height: 1;
  font-family: 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif;
}

.award__title {
  font-size: 15px;
  font-weight: 900;
  line-height: 1.2;
}

.award[data-earned='false'] .award__title {
  color: var(--c-ink-2);
}
</style>
