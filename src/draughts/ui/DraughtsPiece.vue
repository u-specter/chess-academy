<script setup lang="ts">
/**
 * Шашка из макета Puzzle.dc.html: круг 72% клетки, внутренний обод 4px и грань 4px снизу.
 * Код: w/b — простая, W/B — дамка. Дамки в макетах нет — собрана из токенов: жёлтая корона-обод.
 */
import { computed } from 'vue';

const props = defineProps<{ code: string; ghost?: boolean }>();
const white = computed(() => props.code.toLowerCase() === 'w');
const king = computed(() => props.code === 'W' || props.code === 'B');
</script>

<template>
  <div
    class="man"
    :class="{ 'man--white': white, 'man--black': !white, 'man--king': king, 'man--ghost': ghost }"
    :data-king="king ? 'true' : undefined"
  >
    <svg v-if="king" class="crown" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 17h16l1.5-9-5 3.5L12 5l-4.5 6.5-5-3.5z" />
    </svg>
  </div>
</template>

<style scoped>
.man {
  width: 72%;
  aspect-ratio: 1;
  border-radius: 50%;
  display: grid;
  place-items: center;
}

.man--white {
  background: var(--man-white);
  box-shadow:
    inset 0 0 0 4px var(--man-white-rim),
    0 4px 0 var(--man-edge);
}

.man--black {
  background: var(--man-black);
  box-shadow:
    inset 0 0 0 4px var(--man-black-rim),
    0 4px 0 var(--man-edge);
}

.man--ghost {
  opacity: 0.45;
}

.crown {
  width: 58%;
  height: 58%;
  fill: var(--c-yellow);
  stroke: var(--c-yellow-edge);
  stroke-width: 1.6;
  stroke-linejoin: round;
}
</style>
