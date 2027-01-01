<script setup lang="ts">
import { computed, ref } from 'vue';
import { isDarkSquare, parseSquare, squareAt, squaresTopDown } from './geometry';
import type { BoardMove, Mark, Orientation, Square } from './types';
import type { BoardTheme } from './themes';
import { settings } from '../lib/settings';

/**
 * Доска N×N для шахмат и шашек. Разметка повторяет доску из design/screens/Puzzle.dc.html:
 * рамка 10px со скруглением 24px и гранью 8px, сетка клеток, координаты внутри крайних клеток.
 * Ход: тап по фигуре → тап по клетке, или перетаскивание (Pointer Events).
 * Какие ходы возможны, доска не знает — спрашивает targetsOf.
 */
const props = withDefaults(
  defineProps<{
    n: number;
    pieces: Partial<Record<Square, string>>;
    label: string;
    theme?: BoardTheme;
    orientation?: Orientation;
    marks?: Partial<Record<Square, Mark>>;
    interactive?: boolean;
    /** Подписи полей вместо букв и цифр на краю: на доске 10×10 — номера 1–50 (FMJD 2.6). */
    squareTags?: Partial<Record<Square, string>> | null;
    targetsOf?: (from: Square) => Square[];
  }>(),
  { theme: 'wood', orientation: 'white', marks: () => ({}), interactive: false, squareTags: null, targetsOf: () => [] },
);

const emit = defineEmits<{
  move: [move: BoardMove];
  /** Тап, который не стал ходом: по фигуре без ходов или по недоступной клетке при выбранной фигуре. */
  reject: [square: Square, selected: Square | null];
}>();

defineSlots<{ piece(props: { code: string; square: Square }): unknown }>();

const DRAG_THRESHOLD_PX = 6;

const showCoordinates = computed(() => settings.value.coordinates);

const grid = ref<HTMLElement | null>(null);
const selected = ref<Square | null>(null);
const drag = ref<{ from: Square; pointerId: number; startX: number; startY: number; x: number; y: number; active: boolean; wasSelected: boolean } | null>(null);

const squares = computed(() => squaresTopDown(props.n, props.orientation));
const selectedTargets = computed(() => (selected.value ? props.targetsOf(selected.value) : []));

const shownMarks = computed<Partial<Record<Square, Mark>>>(() => {
  const out: Partial<Record<Square, Mark>> = { ...props.marks };
  if (selected.value) {
    out[selected.value] = 'go';
    for (const t of selectedTargets.value) out[t] = out[t] ?? 'go';
  }
  return out;
});

const cells = computed(() =>
  squares.value.map((square, i) => {
    const row = Math.floor(i / props.n);
    const col = i % props.n;
    const { file, rank } = parseSquare(square);
    return {
      square,
      dark: isDarkSquare(square),
      mark: shownMarks.value[square] ?? null,
      piece: props.pieces[square] ?? null,
      rankTag: props.squareTags ? (props.squareTags[square] ?? '') : col === 0 ? String(rank) : '',
      fileTag: !props.squareTags && row === props.n - 1 ? 'abcdefghij'.charAt(file) : '',
    };
  }),
);

const ghostStyle = computed(() => {
  const d = drag.value;
  const el = grid.value;
  if (!d?.active || !el) return null;
  const rect = el.getBoundingClientRect();
  const cell = rect.width / props.n;
  return {
    width: `${cell}px`,
    height: `${cell}px`,
    transform: `translate(${d.x - rect.left - cell / 2}px, ${d.y - rect.top - cell}px) scale(1.4)`,
  };
});

function squareFromEvent(e: PointerEvent): Square | null {
  const el = grid.value;
  return el ? squareAt(e.clientX, e.clientY, el.getBoundingClientRect(), props.n, props.orientation) : null;
}

function tryMove(from: Square, to: Square): boolean {
  if (!props.targetsOf(from).includes(to)) return false;
  selected.value = null;
  emit('move', { from, to });
  return true;
}

function onPointerDown(e: PointerEvent): void {
  if (!props.interactive || !e.isPrimary) return;
  const sq = squareFromEvent(e);
  if (!sq) return;
  if (selected.value && selected.value !== sq && tryMove(selected.value, sq)) return;
  if (props.pieces[sq] && props.targetsOf(sq).length > 0) {
    const wasSelected = selected.value === sq;
    selected.value = sq;
    drag.value = { from: sq, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, active: false, wasSelected };
    grid.value?.setPointerCapture?.(e.pointerId);
    return;
  }
  const prev = selected.value;
  selected.value = null;
  if (props.pieces[sq] || prev) emit('reject', sq, prev);
}

function onPointerMove(e: PointerEvent): void {
  const d = drag.value;
  if (!d || e.pointerId !== d.pointerId) return;
  const moved = Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > DRAG_THRESHOLD_PX;
  drag.value = { ...d, x: e.clientX, y: e.clientY, active: d.active || moved };
}

function onPointerUp(e: PointerEvent): void {
  const d = drag.value;
  if (!d || e.pointerId !== d.pointerId) return;
  drag.value = null;
  if (!d.active) {
    // Тап по уже выбранной фигуре снимает выбор
    if (d.wasSelected) selected.value = null;
    return;
  }
  const to = squareFromEvent(e);
  if (to && to !== d.from && tryMove(d.from, to)) return;
  if (to !== d.from) selected.value = null;
}

function onPointerCancel(): void {
  drag.value = null;
}

/** Сбросить выбор снаружи (например, при смене позиции). */
function clearSelection(): void {
  selected.value = null;
  drag.value = null;
}

/** Выбрать фигуру снаружи (например, чтобы продолжить многоходовое взятие без лишнего тапа). */
function select(square: Square): void {
  selected.value = square;
}

defineExpose({ clearSelection, select });
</script>

<template>
  <div class="frame" :class="`board-theme--${theme}`">
    <div
      ref="grid"
      class="grid"
      :class="{ 'grid--interactive': interactive }"
      role="img"
      :aria-label="label"
      :style="{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <div
        v-for="c in cells"
        :key="c.square"
        class="cell"
        :class="{
          'cell--dark': c.dark,
          'cell--go': c.mark === 'go',
          'cell--hit': c.mark === 'hit',
        }"
        :data-square="c.square"
        :data-mark="c.mark ?? undefined"
      >
        <span v-if="showCoordinates && c.rankTag" class="tag tag--rank" aria-hidden="true">{{ c.rankTag }}</span>
        <span v-if="showCoordinates && c.fileTag" class="tag tag--file" aria-hidden="true">{{ c.fileTag }}</span>
        <div
          v-if="c.piece"
          class="piece"
          :class="{ 'piece--lifted': drag?.active && drag.from === c.square }"
          :data-piece="c.piece"
        >
          <slot name="piece" :code="c.piece" :square="c.square" />
        </div>
      </div>
      <div v-if="ghostStyle && drag" class="ghost" :style="ghostStyle" aria-hidden="true">
        <slot name="piece" :code="pieces[drag.from] ?? ''" :square="drag.from" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.frame {
  padding: 10px;
  border-radius: var(--r-card);
  background: var(--frame);
  box-shadow: 0 var(--edge-node) 0 var(--frame-edge);
}

.grid {
  position: relative;
  container-type: inline-size;
  display: grid;
  border-radius: var(--r-menu);
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}

/* Пока палец на доске, страница не прокручивается — иначе перетаскивание срывается */
.grid--interactive {
  touch-action: none;
  cursor: pointer;
}

.cell {
  position: relative;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  background: var(--sq-light);
  --tag-ink: var(--sq-tag-light);
}

.cell--dark {
  background: var(--sq-dark);
  --tag-ink: var(--sq-tag-dark);
}

.cell--go {
  box-shadow: inset 0 0 0 var(--mark-ring) var(--mark-go);
}

.cell--hit {
  background: var(--mark-hit-bg);
  box-shadow: inset 0 0 0 var(--mark-ring) var(--mark-hit-ring);
  --tag-ink: var(--mark-hit-tag);
}

.tag {
  position: absolute;
  font-size: max(10px, 2.2cqw);
  line-height: 1;
  font-weight: 900;
  color: var(--tag-ink);
  pointer-events: none;
}

.tag--rank {
  left: 6%;
  top: 4%;
}

.tag--file {
  right: 7%;
  bottom: 5%;
}

.piece {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.piece--lifted {
  opacity: 0.3;
}

.ghost {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 2;
  display: grid;
  place-items: center;
  pointer-events: none;
  transform-origin: 50% 50%;
}
</style>
