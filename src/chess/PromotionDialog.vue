<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import ChessPiece from './ChessPiece.vue';
import type { PromotionPiece } from './position';

/** Выбор фигуры при превращении пешки. Собран из токенов: карточка 24px, толстые кнопки. */
const props = defineProps<{ color: 'w' | 'b' }>();
const emit = defineEmits<{ pick: [piece: PromotionPiece]; cancel: [] }>();

const OPTIONS: readonly { piece: PromotionPiece; code: string; label: string }[] = [
  { piece: 'q', code: 'Q', label: 'Ферзь' },
  { piece: 'r', code: 'R', label: 'Ладья' },
  { piece: 'b', code: 'B', label: 'Слон' },
  { piece: 'n', code: 'N', label: 'Конь' },
];

const first = ref<HTMLButtonElement[]>([]);

/**
 * Доска ходит уже по pointerdown, поэтому click того же касания приходит в только что открытое окно:
 * закрыл бы его (поле вне карточки) или выбрал бы фигуру. Клик принимаем, только если касание началось здесь;
 * detail 0 — клавиатура.
 */
let startedHere = false;

function onPointerDown(): void {
  startedHere = true;
}

function onClickCapture(e: MouseEvent): void {
  if (!startedHere && e.detail !== 0) e.stopPropagation();
}

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') emit('cancel');
}

onMounted(async () => {
  window.addEventListener('keydown', onKey);
  await nextTick();
  first.value[0]?.focus();
});

onUnmounted(() => window.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="overlay" @pointerdown.capture="onPointerDown" @click.capture="onClickCapture" @click.self="emit('cancel')">
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="promo-title">
      <h2 id="promo-title" class="dialog__title">Во что превратить пешку?</h2>
      <div class="options">
        <button
          v-for="o in OPTIONS"
          :key="o.piece"
          ref="first"
          type="button"
          class="option"
          :aria-label="o.label"
          @click="emit('pick', o.piece)"
        >
          <ChessPiece :code="`${props.color}${o.code}`" />
          <span class="option__label">{{ o.label }}</span>
        </button>
      </div>
      <button type="button" class="btn btn--white cancel" @click="emit('cancel')">Отмена</button>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(29, 27, 58, 0.55);
}

.dialog {
  width: min(100%, 420px);
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 22px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  box-shadow: 0 var(--edge-tile) 0 var(--c-card-line);
}

.dialog__title {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
}

.options {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 4px 6px;
  border: 0;
  border-radius: var(--r-button);
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
  font-weight: 900;
  box-shadow: 0 var(--edge-tab) 0 var(--c-purple-soft-2);
  cursor: pointer;
}

.option:active {
  transform: translateY(var(--edge-tab));
  box-shadow: none;
}

.option :deep(.chess-piece) {
  width: 56px;
  height: 56px;
}

.option__label {
  font-size: 13px;
}

.cancel {
  align-self: stretch;
}
</style>
