<script setup lang="ts">
/** Простые линейные иконки (DESIGN.md: «иконки — простые линейные SVG»). */
defineProps<{
  name: 'streak' | 'points' | 'today' | 'course' | 'puzzles' | 'library' | 'progress' | 'settings' | 'back';
  size?: number;
}>();
</script>

<template>
  <svg
    aria-hidden="true"
    :width="size ?? 22"
    :height="size ?? 22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.4"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path
      v-if="name === 'streak'"
      d="M12 2.5c.6 4.4-5 6.6-5 12.1a5 5 0 0 0 10 0c0-2.2-1.1-3.3-1.7-5 0 2.2-1.6 2.8-2.2 2.8C14.2 9.3 14.6 5.3 12 2.5Z"
    />
    <path
      v-else-if="name === 'points'"
      d="m12 3 2.8 5.8 6.2.8-4.5 4.3 1.1 6.2L12 17.1 6.4 20.1l1.1-6.2L3 9.6l6.2-.8Z"
    />
    <template v-else-if="name === 'today'">
      <path d="M4 10.5 12 4l8 6.5V20H4Z" />
      <path d="M10 20v-6h4v6" />
    </template>
    <template v-else-if="name === 'course'">
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
    </template>
    <template v-else-if="name === 'puzzles'">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 12h16M12 4v16" />
    </template>
    <template v-else-if="name === 'library'">
      <path d="M5 4h5v16H5ZM10 4h4v16h-4Z" />
      <path d="m14.5 5 4-1 2.5 15.5-4 1Z" />
    </template>
    <template v-else-if="name === 'settings'">
      <path d="M4 7h9M18 7h2M4 17h3M12 17h8" />
      <circle cx="15.5" cy="7" r="2.5" />
      <circle cx="9.5" cy="17" r="2.5" />
    </template>
    <path v-else-if="name === 'back'" d="M15 5 8 12l7 7" />
    <template v-else>
      <path d="M5 20V12M12 20V5M19 20v-9" />
    </template>
  </svg>
</template>
