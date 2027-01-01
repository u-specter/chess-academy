<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import BoardGrid from '../../board/BoardGrid.vue';
import type { BoardMove, Mark, Orientation } from '../../board/types';
import { boardSize, squareCount } from '../board';
import { squareToAlg } from '../notation';
import { stepBetween } from '../step';
import { playSound } from '../../lib/sound';
import type { IllegalReason, Move, Position } from '../types';
import DraughtsPiece from './DraughtsPiece.vue';
import {
  boardPieces,
  currentSquare,
  ghostSquares,
  rejectReason,
  step,
  targetsFor,
  type PartialInput,
} from './input-state';

/**
 * Шашечная доска 8×8 или 10×10. Взятие вводится по полям: после каждого промежуточного поля
 * шашка остаётся выбранной, взятые шашки видны «призраками» до конца хода (Минспорт 6.1.5.12; FMJD 4.11).
 */
const props = withDefaults(
  defineProps<{
    position: Position;
    label: string;
    interactive?: boolean;
    orientation?: Orientation;
    /** Дополнительные отметки (подсказка, решение); «призраки» взятия поверх них. */
    marks?: Partial<Record<string, Mark>>;
  }>(),
  { interactive: true, orientation: 'white', marks: () => ({}) },
);

const emit = defineEmits<{
  played: [move: Move];
  rejected: [reason: IllegalReason | 'ambiguous'];
}>();

const board = ref<InstanceType<typeof BoardGrid> | null>(null);
const partial = ref<PartialInput | null>(null);

// Звук — только когда новая позиция получилась одним полным ходом (промежуточные удары взятия не озвучиваются).
watch(
  () => props.position,
  (next, prev) => {
    const change = stepBetween(prev, next);
    if (change) playSound(change);
  },
);

// Новая позиция или доска стала неактивной (решение посреди взятия) — бросить начатый ввод.
watch(
  () => [props.position, props.interactive] as const,
  () => {
    partial.value = null;
    board.value?.clearSelection();
  },
);

const n = computed(() => boardSize(props.position.variant));
/** Международные шашки пишут номерами полей (FMJD 2.6, 8.2), поэтому на доске номера, а не буквы. */
const squareTags = computed(() => {
  const { variant } = props.position;
  if (variant !== 'international') return null;
  return Object.fromEntries(Array.from({ length: squareCount(variant) }, (_, i) => [squareToAlg(variant, i + 1), String(i + 1)]));
});
const pieces = computed(() => boardPieces(props.position, partial.value));
const ghosts = computed(() => ghostSquares(props.position, partial.value));
const allMarks = computed<Partial<Record<string, Mark>>>(() => ({
  ...props.marks,
  ...Object.fromEntries(ghosts.value.map((s) => [s, 'hit' as const])),
}));

function targetsOf(square: string): string[] {
  return targetsFor(props.position, partial.value, square);
}

async function onMove(m: BoardMove): Promise<void> {
  const r = step(props.position, partial.value, m.from, m.to);
  if (r.kind === 'done') {
    partial.value = null;
    emit('played', r.move);
    return;
  }
  if (r.kind === 'partial') {
    partial.value = r.input;
    await nextTick();
    const at = currentSquare(props.position, r.input);
    if (at) board.value?.select(at);
    return;
  }
  if (r.reason) emit('rejected', r.reason);
}

async function onReject(square: string, selected: string | null): Promise<void> {
  if (partial.value) {
    // Начатое взятие нельзя бросить: возвращаем выбор на шашку
    await nextTick();
    const at = currentSquare(props.position, partial.value);
    if (at) board.value?.select(at);
    return;
  }
  const reason = rejectReason(props.position, square, selected);
  if (reason) emit('rejected', reason);
}

function piece(code: string, square: string): { code: string; ghost: boolean } {
  return { code, ghost: ghosts.value.includes(square) };
}
</script>

<template>
  <BoardGrid
    ref="board"
    :n="n"
    :pieces="pieces"
    :label="label"
    theme="draughts"
    :marks="allMarks"
    :orientation="orientation"
    :interactive="interactive"
    :square-tags="squareTags"
    :targets-of="targetsOf"
    @move="onMove"
    @reject="onReject"
  >
    <template #piece="{ code, square }">
      <DraughtsPiece v-bind="piece(code, square)" />
    </template>
  </BoardGrid>
</template>
