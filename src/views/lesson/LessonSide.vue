<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import { plural } from '../../lib/plural';
import type { SourceLine } from '../../lessons/catalog';
import type { LessonStep } from '../../content/types';
import type { Completion, Feedback } from './useLessonSession';

/** Карточка шага под доской (на телефоне) или справа от неё: текст, ответ на ход, источник. Разметка — Lesson.dc.html. */
const props = defineProps<{
  step: LessonStep;
  counter: string;
  feedback: Feedback;
  replying: boolean;
  showMove: boolean;
  isLast: boolean;
  completion: Completion | null;
  completedBefore: boolean;
  sources: readonly SourceLine[];
  moves: string;
  /** Сколько ходов сыграно в шаге (атрибут data-ply — по нему тесты ждут ответа соперника). */
  ply: number;
  draft: boolean;
  /** На доске есть пометки: на телефоне легенда показывается здесь, под текстом. */
  hasMarks: boolean;
}>();

const emit = defineEmits<{ retry: []; reveal: [] }>();

const pointsText = computed(() => {
  const p = props.completion?.points ?? 0;
  return p > 0 ? `Урок пройден: +${p} ${plural(p, ['очко', 'очка', 'очков'])}` : 'Урок пройден';
});

const showOnly = computed(() => props.step.expected.length === 0);
const lessonFinished = computed(() => props.isLast && props.feedback.kind === 'solved' && (props.completion !== null || props.completedBefore));

/** Одна живая область для диктора — то, что сейчас появилось на экране. */
const announcement = computed(() => {
  const f = props.feedback;
  if (props.replying) return 'Верно! Соперник отвечает.';
  if (f.kind === 'mistake') return `Ход ${f.moveText} — ошибка. ${f.replyText ? `Ответ: ${f.replyText}. ` : ''}${f.text}`;
  if (f.kind === 'wrong') return `Ход ${f.moveText} здесь не подходит. Попробуйте ещё раз.`;
  if (f.kind === 'solved' && !showOnly.value) {
    if (!props.isLast) return 'Верно. Можно дальше.';
    return lessonFinished.value ? `Верно. ${pointsText.value}` : 'Верно. Последний шаг пройден.';
  }
  return '';
});

/**
 * Касание доски заканчивается «совместимыми» событиями мыши уже после хода: они уводят фокус на body.
 * Поэтому фокус переводим чуть позже них.
 */
const AFTER_TAP_MS = 120;

const feedbackEl = ref<HTMLElement | null>(null);
const retryButton = ref<HTMLButtonElement | null>(null);
let focusTimer: ReturnType<typeof setTimeout> | null = null;

// Ответ на ход (ошибка, «не то», «верно») показываем целиком: на телефоне он под доской,
// а снизу его закрывал бы липкий ряд кнопок. После ошибки фокус — на «Ещё раз»:
// доска на время опровержения ходы не принимает.
watch(
  () => props.feedback,
  async (f) => {
    if (f.kind === 'none' || (f.kind === 'solved' && showOnly.value)) return;
    await nextTick();
    feedbackEl.value?.scrollIntoView({ block: 'nearest' });
    if (f.kind !== 'mistake') return;
    if (focusTimer !== null) clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      focusTimer = null;
      retryButton.value?.focus({ preventScroll: true });
    }, AFTER_TAP_MS);
  },
);

onUnmounted(() => {
  if (focusTimer !== null) clearTimeout(focusTimer);
});

const lichessUrl = (id: string): string => `https://lichess.org/training/${id}`;
</script>

<template>
  <div class="side">
    <div ref="feedbackEl" class="feedback">
      <div v-if="replying" class="note note--purple">
        <div class="note__text">Верно! Соперник отвечает…</div>
      </div>

      <div v-if="feedback.kind === 'mistake'" class="note note--coral" data-testid="mistake">
        <div class="note__head">Так проигрывают</div>
        <div class="note__text">
          <strong>{{ feedback.moveText }}?</strong>
          <template v-if="feedback.replyText && !feedback.text.includes(feedback.replyText)"> Ответ: <strong>{{ feedback.replyText }}</strong>.</template>
          {{ feedback.text }}
        </div>
        <div class="note__actions">
          <button ref="retryButton" type="button" class="btn btn--white" @click="emit('retry')">Ещё раз</button>
          <button type="button" class="btn btn--yellow" @click="emit('reveal')">Показать ход</button>
        </div>
      </div>

      <div v-else-if="feedback.kind === 'wrong'" class="note note--coral" data-testid="wrong">
        <div class="note__head">Не то</div>
        <div class="note__text">Ход {{ feedback.moveText }} здесь не подходит. Попробуйте ещё раз.</div>
        <div v-if="!showMove" class="note__actions">
          <button type="button" class="btn btn--yellow" @click="emit('reveal')">Показать ход</button>
        </div>
      </div>

      <div v-else-if="feedback.kind === 'solved' && !showOnly" class="note note--green" data-testid="solved">
        <div class="note__head">Верно</div>
        <div class="note__text">{{ isLast ? 'Последний шаг пройден.' : 'Шаг пройден — можно дальше.' }}</div>
      </div>

      <div v-if="showMove && feedback.kind !== 'solved' && feedback.kind !== 'mistake'" class="note note--yellow" data-testid="reveal">
        <div class="note__head">Подсказка</div>
        <div class="note__text">Ход обведён на доске: откуда и куда.</div>
      </div>
    </div>

    <div class="card" data-testid="step" :data-step="step.n" :data-ply="ply">
      <div class="tags">
        <div class="counter" data-testid="counter">{{ counter }}</div>
        <div v-if="draft" class="draft" data-testid="draft" title="Урок прошёл проверку движком и ждёт вашей проверки">Черновик</div>
      </div>
      <h2 class="title" data-testid="step-title" tabindex="-1">{{ step.title }}</h2>
      <p class="text">{{ step.text }}</p>
      <div v-if="hasMarks" class="legend">
        <span class="legend__item"><span aria-hidden="true" class="legend__go" />Ход</span>
        <span class="legend__item"><span aria-hidden="true" class="legend__hit" />Под ударом</span>
      </div>
      <div v-if="moves" class="moves" data-testid="moves">{{ moves }}</div>
      <div v-if="lessonFinished" class="done-chip" data-testid="lesson-done">{{ pointsText }}</div>
    </div>

    <div class="sr-only" role="status" aria-live="polite">{{ announcement }}</div>

    <div class="source" data-testid="source">
      <div class="source__head">Источник</div>
      <ul class="source__list">
        <li v-for="s in sources" :key="s.title">
          <a v-if="s.url" :href="s.url" target="_blank" rel="noopener noreferrer">{{ s.title }}</a>
          <template v-else>{{ s.title }}</template>
          <template v-if="s.puzzles.length">
            — задачи
            <template v-for="(id, i) in s.puzzles" :key="id">
              <a :href="lichessUrl(id)" target="_blank" rel="noopener noreferrer">{{ id }}</a><template v-if="i < s.puzzles.length - 1">, </template>
            </template>
          </template>
        </li>
      </ul>
    </div>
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

.feedback {
  display: flex;
  flex-direction: column;
  gap: 16px;
  /* Липкий ряд «Назад / Дальше» не должен закрывать ответ на ход */
  scroll-margin-bottom: calc(var(--button-h) + 40px + env(safe-area-inset-bottom));
  scroll-margin-top: 12px;
}

.feedback:empty {
  display: none;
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

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.draft {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: var(--r-tag);
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

/* Легенда в карточке — только на телефоне; на широком экране она под доской */
.legend {
  display: none;
  flex-wrap: wrap;
  gap: 6px 18px;
  font-size: 15px;
  color: var(--c-ink-2);
}

.legend__item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.legend__go {
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 4px solid var(--mark-go);
  border-radius: 3px;
}

.legend__hit {
  width: 16px;
  height: 16px;
  box-sizing: border-box;
  border: 3px solid var(--mark-hit-ring);
  background: var(--mark-hit-bg);
  border-radius: 3px;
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

.title {
  margin: 0;
  font-size: 30px;
  line-height: 1.15;
}

.title:focus {
  outline: none;
}

.text {
  margin: 0;
  font-size: 20px;
  line-height: 1.45;
  color: var(--c-ink);
}

.moves {
  font-size: 18px;
  font-weight: 900;
}

.done-chip {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 14px;
  border-radius: var(--r-menu);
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

.note__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 14px;
  padding-bottom: 6px;
}

.note__actions .btn {
  padding: 0 22px;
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

/* «Источник» — пунктирная рамка из Lesson.dc.html */
.source {
  padding: 14px 20px;
  border: var(--line) dashed var(--c-dash);
  border-radius: var(--r-note);
  font-size: 15px;
  color: var(--c-ink-2);
}

.source__head {
  font-weight: 900;
  color: var(--c-ink);
}

.source__list {
  margin: 4px 0 0;
  padding-left: 18px;
}

.source__list li + li {
  margin-top: 4px;
}

/* Телефон: карточка компактнее, чтобы начало текста шага было видно под доской без прокрутки */
@media (max-width: 600px) {
  .side {
    gap: 16px;
  }

  .card {
    padding: 18px 20px;
    gap: 10px;
  }

  .title {
    font-size: 22px;
  }

  .text {
    font-size: 18px;
  }

  .legend {
    display: flex;
  }
}
</style>
