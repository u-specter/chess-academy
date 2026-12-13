<script setup lang="ts">
import { CHESS_THEMES, type ChessTheme } from '../../board/themes';

/**
 * Тема шахматной доски — четыре темы из theme() в Lesson.dc.html. Каждый вариант — мини-доска
 * 4×4 в цветах темы (классы board-theme--* из tokens.css), выбранный — фиолетовая рамка, как .option.
 */
const theme = defineModel<ChessTheme>({ required: true });

/** Мини-доска: a1 тёмная, как на настоящей (DESIGN.md). */
const CELLS = Array.from({ length: 16 }, (_, i) => (Math.floor(i / 4) + (i % 4)) % 2 === 1);
</script>

<template>
  <div class="themes-box">
    <div class="themes" role="group" aria-label="Тема шахматной доски">
    <button
      v-for="t in CHESS_THEMES"
      :key="t.id"
      type="button"
      class="theme"
      :aria-pressed="theme === t.id"
      :data-theme="t.id"
      @click="theme = t.id"
    >
      <span class="mini" :class="`board-theme--${t.id}`" aria-hidden="true">
        <span v-for="(dark, i) in CELLS" :key="i" class="mini__cell" :class="{ 'mini__cell--dark': dark }" />
      </span>
      <span class="theme__name">{{ t.label }}</span>
      <!-- Выбор виден не только цветом рамки: галочка, как у выбора игр в знакомстве -->
      <svg v-if="theme === t.id" class="theme__tick" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Узко (телефон): 2×2, мини-доска слева от названия — иначе «Зелёная» не помещается */
.themes-box {
  container-type: inline-size;
}

.themes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.theme {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 10px 8px;
  font: inherit;
  color: var(--c-ink);
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-button);
  cursor: pointer;
}

.theme[aria-pressed='true'] {
  background: var(--c-purple-soft);
  border-color: var(--c-purple);
}

.theme {
  position: relative;
}

.theme__name {
  font-size: 15px;
  font-weight: 900;
}

.theme__tick {
  position: absolute;
  top: -10px;
  right: -10px;
  width: 26px;
  height: 26px;
  padding: 4px;
  box-sizing: border-box;
  border-radius: 50%;
  background: var(--c-green);
  box-shadow: 0 0 0 var(--line) var(--c-card);
  fill: none;
  stroke: var(--c-green-ink);
  stroke-width: 3.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Рамка и грань — как у большой доски, в уменьшенном масштабе */
.mini {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  width: 100%;
  max-width: 72px;
  padding: 4px;
  border-radius: var(--r-tag);
  background: var(--frame);
  box-shadow: 0 var(--edge-tab) 0 var(--frame-edge);
}

.mini__cell {
  aspect-ratio: 1;
  background: var(--sq-light);
}

.mini__cell--dark {
  background: var(--sq-dark);
}

.mini__cell:nth-child(1) {
  border-top-left-radius: var(--r-mini-cell);
}

.mini__cell:nth-child(4) {
  border-top-right-radius: var(--r-mini-cell);
}

.mini__cell:nth-child(13) {
  border-bottom-left-radius: var(--r-mini-cell);
}

.mini__cell:nth-child(16) {
  border-bottom-right-radius: var(--r-mini-cell);
}

@container (max-width: 400px) {
  .themes {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .theme {
    flex-direction: row;
    justify-content: flex-start;
    gap: 10px;
    min-height: 64px;
    padding: 8px 10px;
  }

  .mini {
    flex: none;
    width: 44px;
    padding: 3px;
  }

  .mini__cell:nth-child(n) {
    border-radius: 0;
  }
}
</style>
