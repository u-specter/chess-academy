<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { plural } from '../../lib/plural';
import { POINTS } from '../../progress/points';
import type { HintLevel } from '../../progress/types';
import { motifOf } from '../../puzzles/motifs';
import { playedText, solutionText, type Run } from '../../puzzles/runner';
import { taskText } from '../../puzzles/texts';
import type { Recorded } from './usePuzzleSession';

/** Правая колонка экрана «Задачи»: карточка условия, сообщения, подсказка, решение, кнопки. Разметка — Puzzle.dc.html. */
const props = defineProps<{
  run: Run;
  counter: string;
  revanche: boolean;
  hintLevel: HintLevel;
  wrongText: string;
  ruleMessage: string;
  replying: boolean;
  recorded: Recorded | null;
  finished: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{ hint: []; solution: []; next: [] }>();

const motif = computed(() => motifOf(props.run.puzzle));
/** Подсказка первого уровня: у шашечной задачи — своя (из макета или генератора), у шахматной — по мотиву. */
const hintText = computed(() => (props.run.game === 'chess' ? motif.value.hint : props.run.puzzle.hint || motif.value.hint));
const task = computed(() => taskText(props.run.puzzle, props.run.side));
const moves = computed(() => playedText(props.run));
const solution = computed(() => solutionText(props.run.puzzle));
/** Тема видна после решения или с первой подсказки (06 §4.2, §4.5). */
const themeOpen = computed(() => props.finished || props.hintLevel > 0);
const solved = computed(() => props.run.done && props.hintLevel < 3);

const reward = computed(() =>
  props.revanche ? `+${POINTS.revancheOnTime} за реванш, +${POINTS.revancheCleared} если отыгран` : `+${POINTS.clean} очков с первого раза`,
);

const circledText = computed(() =>
  props.run.game === 'chess' ? 'Фигура, которой нужно ходить, обведена на доске.' : 'Шашка, которой нужно ходить, обведена на доске.',
);

const solutionButton = ref<HTMLButtonElement | null>(null);
const nextButton = ref<HTMLButtonElement | null>(null);

/** Нажатая кнопка становится недоступной — переводим фокус дальше, чтобы он не терялся. */
async function onHint(): Promise<void> {
  emit('hint');
  await nextTick();
  if (props.hintLevel >= 2) solutionButton.value?.focus();
}

/** Второй клик двойного тапа (detail = 2) пропускаем, иначе он перелистнёт ещё одну задачу. */
function onNext(event: MouseEvent): void {
  if (event.detail <= 1) emit('next');
}

async function onSolution(): Promise<void> {
  emit('solution');
  await nextTick();
  nextButton.value?.focus();
}

/** Одна живая область для диктора: объявляет то, что сейчас появилось на экране. */
const announcement = computed(() => {
  if (props.hintLevel === 3) return `Решение: ${solution.value}`;
  if (solved.value) return `Верно. Тема: ${motif.value.ru}. ${pointsText.value}`;
  if (props.replying) return 'Верно! Соперник отвечает.';
  if (props.wrongText && !props.finished) return `Не то. Ход ${props.wrongText} не решает задачу.`;
  if (props.ruleMessage) return props.ruleMessage;
  if (props.hintLevel === 2) return `Подсказка: ${hintText.value} ${circledText.value}`;
  if (props.hintLevel === 1) return `Подсказка: ${hintText.value}`;
  return '';
});

const pointsText = computed(() => {
  const p = props.recorded?.points ?? 0;
  return p > 0 ? `+${p} ${plural(p, ['очко', 'очка', 'очков'])}` : '';
});
</script>

<template>
  <div class="side">
    <div class="card" data-testid="puzzle" :data-puzzle-id="run.puzzle.id" :data-ply="run.ply">
      <div class="counter" data-testid="counter">{{ counter }}</div>
      <h2 class="task" data-testid="task" tabindex="-1">{{ task }}</h2>
      <div class="muted" data-testid="theme">
        {{ themeOpen ? `Тема: ${motif.ru}` : 'Тема откроется после решения' }}
      </div>
      <div v-if="moves" class="moves" data-testid="moves">{{ moves }}</div>
      <div class="reward">{{ reward }}</div>
    </div>

    <div class="sr-only" role="status" aria-live="polite">{{ announcement }}</div>

    <div v-if="replying" class="note note--purple">
      <div class="note__text">Верно! Соперник отвечает…</div>
    </div>

    <div v-if="ruleMessage" class="note note--coral" data-testid="message">
      <div class="note__text">{{ ruleMessage }}</div>
    </div>

    <div v-if="wrongText && !finished" class="note note--coral" data-testid="wrong">
      <div class="note__head">Не то</div>
      <div class="note__text">Ход {{ wrongText }} не решает задачу. Попробуйте ещё раз — задача уже уйдёт в реванш.</div>
    </div>

    <div v-if="solved" class="note note--green" data-testid="solved">
      <div class="note__head">Верно</div>
      <div class="note__text">
        Тема: {{ motif.ru }}.
        <template v-if="recorded?.cleared"> Реванш отыгран!</template>
        <template v-else-if="recorded?.outcome === 'failed'"> С ошибкой — задача вернётся в реванше.</template>
        <template v-else-if="recorded?.outcome === 'hinted'"> С подсказкой — без очков за «с первого раза».</template>
        <strong v-if="pointsText"> {{ pointsText }}</strong>
      </div>
    </div>

    <div v-if="hintLevel > 0 && hintLevel < 3 && !finished" class="note note--yellow" data-testid="hint">
      <div class="note__head">Подсказка</div>
      <div class="note__text">{{ hintText }}</div>
      <div v-if="hintLevel === 2" class="note__text note__extra">{{ circledText }}</div>
    </div>

    <div v-if="hintLevel === 3" class="note note--green" data-testid="solution">
      <div class="note__head">Решение</div>
      <div class="note__text">{{ solution }}</div>
      <div class="note__text note__extra">Тема: {{ motif.ru }}. Задача вернётся в реванше.</div>
    </div>

    <div class="actions">
      <button type="button" class="btn btn--yellow" :disabled="finished || replying || hintLevel >= 2" @click="onHint">
        Подсказка
      </button>
      <button ref="solutionButton" type="button" class="btn btn--white" :disabled="finished" @click="onSolution">Решение</button>
      <button ref="nextButton" type="button" class="btn btn--green" :disabled="busy" @click="onNext">Следующая</button>
    </div>
    <p class="foot">Ошиблись — задача уйдёт в «реванш» и вернётся завтра.</p>
  </div>
</template>

<style scoped>
.side {
  flex: 1 1 320px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 26px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.counter {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--r-tag);
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.task {
  margin: 0;
  font-size: 30px;
  line-height: 1.15;
}

.muted {
  font-size: 16px;
  color: var(--c-ink-2);
}

.moves {
  font-size: 18px;
  font-weight: 900;
}

.reward {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  padding: 0 12px;
  border-radius: var(--r-chip);
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
  font-weight: 900;
}

.note {
  padding: 16px 20px;
  border: var(--line) solid;
  border-radius: var(--r-note);
}

.note__head {
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.note__text {
  font-size: 18px;
}

.note__extra {
  margin-top: 6px;
  font-size: 16px;
  color: var(--c-ink-2);
}

.note--green {
  border-color: var(--c-green);
  background: var(--c-green-soft-2);
}

.note--green .note__head {
  color: var(--c-green-deep);
}

.note--yellow {
  border-color: var(--c-yellow);
  background: var(--c-yellow-soft-2);
}

.note--yellow .note__head {
  color: var(--c-yellow-soft-ink);
}

.note--coral {
  border-color: var(--c-coral-soft-line);
  background: var(--c-coral-soft);
}

.note--coral .note__head {
  color: var(--c-coral-edge);
}

.note--purple {
  border-color: var(--c-purple);
  background: var(--c-purple-soft);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: 6px;
}

.actions .btn {
  padding: 0 22px;
}

.actions .btn:disabled {
  opacity: 0.5;
  cursor: default;
  transform: none;
}

.foot {
  margin: 0;
  font-size: 15px;
  color: var(--c-ink-2);
}
</style>
