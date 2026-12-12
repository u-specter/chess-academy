<script setup lang="ts">
/**
 * Путь тем этапа — змейка из Main.dc.html: пройдено (зелёный, галочка), «сейчас» (большой жёлтый с «Начать»),
 * открыто, готовится (серый) и экзамен (тёмный). Сдвиги змейки на телефоне вдвое меньше (07 П-6).
 */
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import type { CourseNode, CourseStage, StageExam } from '../../lessons/course';
import { EXAM_SIZE } from '../../lessons/exam';
import { plural } from '../../lib/plural';
import type { GameId } from '../../puzzles/types';

const props = defineProps<{
  game: GameId;
  stage: CourseStage;
  /** Шагов в уроке: id урока → число. */
  steps: Readonly<Record<string, number>>;
}>();

type Item = { kind: 'topic'; node: CourseNode } | { kind: 'exam'; exam: StageExam | null };

const items = computed<Item[]>(() => [
  ...props.stage.nodes.map((node): Item => ({ kind: 'topic', node })),
  { kind: 'exam', exam: props.stage.exam },
]);

/** Змейка: 0 → 1 → 2 → 1 → 0 … шагов сдвига. */
const ZIGZAG = [0, 1, 2, 1] as const;
const shift = (i: number): number => ZIGZAG[i % ZIGZAG.length] ?? 0;

const isChess = computed(() => props.game === 'chess');
/** U+FE0E — текстовый вид символа, без эмодзи на iOS. */
const GLYPH = { now: '♞︎', other: '♟︎', exam: '♚︎' } as const;

function topicNote(node: CourseNode): string {
  if (node.state === 'done') return 'пройдено · можно повторить';
  if (node.state === 'open') return 'можно начать';
  if (node.state === 'soon') return 'урок готовится';
  const n = node.lessonId ? props.steps[node.lessonId] : undefined;
  return n ? `урок на сегодня · ${n} ${plural(n, ['шаг', 'шага', 'шагов'])}` : 'урок на сегодня';
}

const examTitle = computed(() => `Экзамен: ${props.stage.name.toLowerCase()}`);

function examNote(exam: StageExam | null): string {
  if (!exam) return 'задачи для экзамена ещё собираются';
  if (exam.status === 'passed') return exam.record ? `сдан: ${exam.record.score} из ${exam.record.size}` : 'сдан';
  if (exam.status === 'retake') return 'пересдача завтра';
  return `${EXAM_SIZE} задач · можно сдать сразу`;
}
</script>

<template>
  <ol class="path" aria-label="Путь этапа">
    <li v-for="(item, i) in items" :key="item.kind === 'topic' ? item.node.id : 'exam'" class="step" :class="`step--shift-${shift(i)}`">
      <!-- Тема «сейчас»: кружок крупнее, под подписью — кнопка «Начать» -->
      <div v-if="item.kind === 'topic' && item.node.state === 'now'" class="row row--now" :data-topic="item.node.id" data-now>
        <span class="disc" aria-hidden="true">
          <span v-if="isChess" class="glyph">{{ GLYPH.now }}</span>
          <span v-else class="dot" />
        </span>
        <span class="text">
          <span class="label">{{ item.node.title }}</span>
          <span class="note">{{ topicNote(item.node) }}</span>
          <RouterLink
            v-if="item.node.lessonId"
            :to="`/lesson/${item.node.lessonId}`"
            class="btn btn--green start"
            :data-lesson="item.node.lessonId"
            :aria-label="`Начать урок «${item.node.title}»`"
          >
            Начать
          </RouterLink>
        </span>
      </div>

      <RouterLink
        v-else-if="item.kind === 'topic' && item.node.lessonId"
        :to="`/lesson/${item.node.lessonId}`"
        class="row"
        :class="`row--${item.node.state}`"
        :data-topic="item.node.id"
        :data-lesson="item.node.lessonId"
      >
        <span class="disc" aria-hidden="true">
          <svg v-if="item.node.state === 'done'" width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 21 8 8 15-17" /></svg>
          <span v-else-if="isChess" class="glyph">{{ GLYPH.other }}</span>
          <span v-else class="dot" />
        </span>
        <span class="text">
          <span class="label">{{ item.node.title }}</span>
          <span class="note">{{ topicNote(item.node) }}</span>
        </span>
      </RouterLink>

      <div v-else-if="item.kind === 'topic'" class="row row--soon" :data-topic="item.node.id">
        <span class="disc" aria-hidden="true">
          <span v-if="isChess" class="glyph">{{ GLYPH.other }}</span>
          <span v-else class="dot" />
        </span>
        <span class="text">
          <span class="label">{{ item.node.title }}</span>
          <span class="note">{{ topicNote(item.node) }}</span>
        </span>
      </div>

      <RouterLink
        v-else-if="item.kind === 'exam' && item.exam"
        :to="`/exam/${item.exam.id}`"
        class="row row--exam"
        :class="`row--exam-${item.exam.status}`"
        :data-exam="item.exam.id"
      >
        <span class="disc" aria-hidden="true">
          <svg v-if="item.exam.status === 'passed'" width="44" height="44" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 21 8 8 15-17" /></svg>
          <span v-else-if="isChess" class="glyph">{{ GLYPH.exam }}</span>
          <span v-else class="dot" />
        </span>
        <span class="text">
          <span class="label">{{ examTitle }}</span>
          <span class="note">{{ examNote(item.exam) }}</span>
        </span>
      </RouterLink>

      <div v-else class="row row--exam row--exam-none" data-exam>
        <span class="disc" aria-hidden="true">
          <span v-if="isChess" class="glyph">{{ GLYPH.exam }}</span>
          <span v-else class="dot" />
        </span>
        <span class="text">
          <span class="label">{{ examTitle }}</span>
          <span class="note">{{ examNote(null) }}</span>
        </span>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.path {
  --zig: 14%;
  margin: 0;
  padding: 4px 0 12px;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.step--shift-1 {
  margin-left: var(--zig);
}

.step--shift-2 {
  margin-left: calc(2 * var(--zig));
}

.row {
  --disc: 76px;
  --disc-bg: var(--c-locked);
  --disc-edge: var(--c-locked-edge);
  --disc-ink: var(--c-locked-ink);
  display: flex;
  align-items: center;
  gap: 16px;
  color: var(--c-ink);
  text-decoration: none;
}

.disc {
  flex: none;
  box-sizing: border-box;
  width: var(--disc);
  height: var(--disc);
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--disc-bg);
  box-shadow: 0 var(--edge-node) 0 var(--disc-edge);
  color: var(--disc-ink);
}

.glyph {
  font-size: calc(var(--disc) * 0.53);
  line-height: 1;
  font-family: 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif;
}

/* Шашки: вместо фигуры — шашка того же цвета, что и надпись кружка */
.dot {
  width: 46%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentColor;
  box-shadow: inset 0 0 0 4px var(--c-disc-shine);
}

.text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.label {
  font-weight: 900;
  font-size: 19px;
  line-height: 1.15;
  hyphens: auto;
  overflow-wrap: anywhere;
}

.note {
  font-size: 15px;
  color: var(--c-ink-2);
}

.row--done {
  --disc-bg: var(--c-green);
  --disc-edge: var(--c-green-edge);
  --disc-ink: var(--c-green-ink);
}

.row--open {
  --disc-bg: var(--c-card);
  --disc-edge: var(--c-card-line);
  --disc-ink: var(--c-ink-2);
}

.row--open .disc {
  border: var(--line) solid var(--c-card-line);
}

.row--soon .label {
  color: var(--c-ink-2);
}

.row--now {
  --disc: 108px;
  --disc-bg: var(--c-yellow);
  --disc-edge: var(--c-yellow-edge);
  --disc-ink: var(--c-yellow-ink);
}

.row--now .label {
  font-size: 26px;
}

/* Прокрутка к «сейчас» не прячет кнопку под нижней панелью вкладок (её высота и safe-area — из App.vue) */
.row--now {
  scroll-margin-bottom: calc(var(--bottom-offset, 0px) + env(safe-area-inset-bottom) + 24px);
}

.start {
  margin-top: 2px;
}

.row--exam {
  --disc: 92px;
  --disc-bg: var(--c-dark);
  --disc-edge: var(--c-dark-edge);
  --disc-ink: var(--c-dark-ink);
}

.row--exam .label {
  font-size: 21px;
}

.row--exam-passed {
  --disc-bg: var(--c-green);
  --disc-edge: var(--c-green-edge);
  --disc-ink: var(--c-green-ink);
}

.row--exam-retake .note {
  color: var(--c-coral-edge);
}

.row--exam-none {
  --disc-bg: var(--c-locked);
  --disc-edge: var(--c-locked-edge);
  --disc-ink: var(--c-locked-ink);
}

a.row:hover .label {
  color: var(--c-link);
}

a.row:active .disc {
  transform: translateY(var(--edge-node));
  box-shadow: none;
}

/* Телефон: сдвиги вдвое меньше, кружки чуть мельче — подписи «сейчас» остаётся больше места (07 П-6) */
@media (max-width: 600px) {
  .path {
    --zig: 7%;
    gap: 20px;
  }

  .row {
    --disc: 64px;
    gap: 14px;
  }

  .row--now {
    --disc: 92px;
  }

  .row--now .label {
    font-size: 22px;
  }

  .row--exam {
    --disc: 76px;
  }

  .label {
    font-size: 17px;
  }

  .row--exam .label {
    font-size: 19px;
  }
}
</style>
