<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import { stats } from '../lib/stats';
import { plural } from '../lib/plural';

defineProps<{ compact?: boolean }>();
</script>

<template>
  <div class="chips" :class="{ 'chips--compact': compact }">
    <div class="chip chip--streak" :aria-label="`Серия: ${stats.streakDays} ${plural(stats.streakDays, ['день', 'дня', 'дней'])} подряд`">
      <AppIcon name="streak" :size="20" />
      <span v-if="compact">{{ stats.streakDays }}</span>
      <span v-else>{{ stats.streakDays }} {{ plural(stats.streakDays, ['день', 'дня', 'дней']) }} подряд</span>
    </div>
    <div class="chip chip--points" :aria-label="`${stats.points} ${plural(stats.points, ['очко', 'очка', 'очков'])}`">
      <AppIcon name="points" :size="20" />
      <span v-if="compact">{{ stats.points }}</span>
      <span v-else>{{ stats.points }} {{ plural(stats.points, ['очко', 'очка', 'очков']) }}</span>
    </div>
  </div>
</template>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: var(--r-menu);
  font-weight: 900;
}

.chips--compact .chip {
  gap: 6px;
  padding: 0 12px;
}

.chip--streak {
  background: var(--c-orange-soft);
  color: var(--c-orange-soft-ink);
}

.chip--points {
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
}
</style>
