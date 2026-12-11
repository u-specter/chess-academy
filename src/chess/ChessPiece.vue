<script setup lang="ts">
import { computed } from 'vue';

/** Фигура из набора Cburnett (BSD, автор Colin M.L. Burnett — см. pieces/LICENSE.md). */
const urls = import.meta.glob<string>('./pieces/*.svg', { eager: true, query: '?url', import: 'default' });

const props = defineProps<{ code: string }>();
const src = computed(() => urls[`./pieces/${props.code}.svg`] ?? '');
</script>

<template>
  <img v-if="src" class="chess-piece" :src="src" alt="" draggable="false" />
</template>

<style scoped>
.chess-piece {
  width: 92%;
  height: 92%;
  filter: drop-shadow(0 2px 0 var(--piece-shadow));
  pointer-events: none;
  -webkit-user-drag: none;
}
</style>
