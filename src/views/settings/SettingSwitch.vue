<script setup lang="ts">
/**
 * Переключатель «вкл/выкл» на всю строку. В макетах его нет — собран из токенов DESIGN.md:
 * рамка 3px, скругление кнопки, «толстая» грань без размытия; включено — зелёный.
 */
import { useId } from 'vue';

defineProps<{ title: string; note: string }>();
const on = defineModel<boolean>({ required: true });
const id = useId();
</script>

<template>
  <button
    type="button"
    role="switch"
    class="switch-row"
    :aria-checked="on"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-note`"
    @click="on = !on"
  >
    <span class="switch-row__text">
      <span :id="`${id}-title`" class="switch-row__title">{{ title }}</span>
      <span :id="`${id}-note`" class="switch-row__note">{{ note }}</span>
    </span>
    <span class="track" aria-hidden="true">
      <span class="knob" />
    </span>
    <span class="state" aria-hidden="true">{{ on ? 'Вкл' : 'Выкл' }}</span>
  </button>
</template>

<style scoped>
.switch-row {
  display: grid;
  grid-template-columns: 1fr auto;
  grid-template-rows: auto auto;
  align-items: center;
  gap: 2px 16px;
  width: 100%;
  min-height: 64px;
  padding: 12px 16px;
  font: inherit;
  text-align: left;
  color: var(--c-ink);
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-button);
  cursor: pointer;
}

.switch-row__text {
  grid-row: 1 / span 2;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.switch-row__title {
  font-weight: 900;
}

.switch-row__note {
  font-size: 14px;
  color: var(--c-ink-2);
}

.track {
  position: relative;
  width: 56px;
  height: 32px;
  border-radius: var(--r-switch);
  background: var(--c-locked);
  box-shadow: 0 var(--edge-tab) 0 var(--c-locked-edge);
  transition: background 120ms;
}

.knob {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--c-card);
  transition: transform 120ms;
}

.state {
  justify-self: center;
  font-size: 13px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--c-ink-2);
}

.switch-row[aria-checked='true'] .track {
  background: var(--c-green);
  box-shadow: 0 var(--edge-tab) 0 var(--c-green-edge);
}

.switch-row[aria-checked='true'] .knob {
  transform: translateX(24px);
}

.switch-row[aria-checked='true'] .state {
  color: var(--c-green-deep);
}

@media (prefers-reduced-motion: reduce) {
  .track,
  .knob {
    transition: none;
  }
}
</style>
