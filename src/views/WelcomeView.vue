<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { GAME_TITLE } from '../lessons/catalog';
import { markOnboarded } from '../lib/onboarding';
import { plural } from '../lib/plural';
import { progressStore } from '../lib/progress';
import { isStandalone } from '../lib/storage';
import { WEEK_GOAL } from '../progress/activity';
import { now } from '../progress/clock';
import type { StartLevel } from '../progress/types';
import { WEEK_GOAL_MAX, WEEK_GOAL_MIN } from '../progress/validate';
import type { GameId } from '../puzzles/types';

/**
 * Знакомство при первом запуске (07 Q1): игры, уровень по каждой, цель недели и совет поставить
 * приложение на главный экран до начала занятий (PLAN, пробел 2). Макета нет — собрано из карточек,
 * «толстых» кнопок и кружков шагов Lesson.dc.html. Выбор сохраняется в прогрессе и попадает в экспорт.
 */
const router = useRouter();

const GAMES: readonly { id: GameId; note: string }[] = [
  { id: 'chess', note: 'Фигуры, тактика, дебют и эндшпиль' },
  { id: 'russian', note: 'Доска 8×8, простая шашка бьёт и назад' },
  { id: 'international', note: 'Доска 10×10, 20 шашек у каждого' },
];
const GOALS = Array.from({ length: WEEK_GOAL_MAX - WEEK_GOAL_MIN + 1 }, (_, i) => WEEK_GOAL_MIN + i);
const STEPS = ['Игры', 'Уровень', 'Цель', 'Готово'] as const;

const step = ref(0);
const games = ref<GameId[]>([]);
const levels = ref<Partial<Record<GameId, StartLevel>>>({});
const weekGoal = ref(WEEK_GOAL);
const saving = ref(false);
const error = ref('');
const installed = isStandalone();

// Знакомство заново (со служебной страницы) — прежний выбор уже отмечен.
onMounted(async () => {
  try {
    const saved = await (await progressStore()).profile();
    // Пока читали, ученик мог уже начать выбирать — его выбор важнее.
    if (!saved || games.value.length > 0 || step.value !== 0) return;
    games.value = [...saved.games];
    levels.value = { ...saved.levels };
    weekGoal.value = saved.weekGoal;
  } catch {
    // Нет хранилища — начинаем с чистого выбора; ошибку покажет сохранение.
  }
});

function toggleGame(id: GameId): void {
  if (!games.value.includes(id)) {
    games.value = [...games.value, id];
    return;
  }
  games.value = games.value.filter((g) => g !== id);
  levels.value = Object.fromEntries(Object.entries(levels.value).filter(([g]) => g !== id));
}

const levelOf = (id: GameId): StartLevel => levels.value[id] ?? 'new';
function setLevel(id: GameId, level: StartLevel): void {
  levels.value = { ...levels.value, [id]: level };
}

const canGoOn = computed(() => step.value !== 0 || games.value.length > 0);
const DAYS = ['день', 'дня', 'дней'] as const;
const goalText = (n: number): string => `${n} ${plural(n, DAYS)} в неделю`;

const summary = computed(() =>
  games.value.map((id) => `${GAME_TITLE[id]} — ${levelOf(id) === 'rules' ? 'правила знаю, начну с экзамена' : 'с правил'}`),
);

function back(): void {
  if (step.value > 0) step.value -= 1;
}

function next(): void {
  if (canGoOn.value && step.value < STEPS.length - 1) step.value += 1;
}

async function finish(): Promise<void> {
  if (saving.value || games.value.length === 0) return;
  saving.value = true;
  error.value = '';
  try {
    const chosen = Object.fromEntries(games.value.map((id) => [id, levelOf(id)]));
    await (await progressStore()).saveProfile({ games: [...games.value], levels: chosen, weekGoal: weekGoal.value, at: now().getTime() });
    markOnboarded();
    await router.replace({ path: '/', query: { game: games.value[0] } });
  } catch (e) {
    error.value = `Не удалось сохранить выбор: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    saving.value = false;
  }
}

async function skip(): Promise<void> {
  markOnboarded();
  await router.replace('/');
}

// Новый шаг — фокус на его заголовок, чтобы экранный диктор прочитал вопрос.
const titleEl = ref<HTMLElement | null>(null);
watch(step, async () => {
  await nextTick();
  window.scrollTo({ top: 0 });
  titleEl.value?.focus();
});
</script>

<template>
  <main class="welcome">
    <ol class="dots" aria-label="Шаги знакомства">
      <li v-for="(name, i) in STEPS" :key="name" class="dot" :class="{ 'dot--done': i < step, 'dot--now': i === step }" :aria-current="i === step ? 'step' : undefined">
        <span aria-hidden="true">{{ i + 1 }}</span>
        <span class="sr-only">Шаг {{ i + 1 }}: {{ name }}</span>
      </li>
    </ol>

    <section v-if="step === 0" class="step" data-testid="welcome-games" aria-labelledby="step-title">
      <h1 id="step-title" ref="titleEl" tabindex="-1" class="title">Во что будем учиться играть?</h1>
      <p class="lead">Можно выбрать несколько. Потом переключаться между играми — вкладками.</p>
      <div class="choices" role="group" aria-label="Игры">
        <button
          v-for="g in GAMES"
          :key="g.id"
          type="button"
          class="choice"
          :class="`choice--${g.id}`"
          :aria-pressed="games.includes(g.id)"
          :data-game="g.id"
          @click="toggleGame(g.id)"
        >
          <span class="choice__disc" aria-hidden="true">
            <span v-if="g.id === 'chess'" class="choice__glyph">♞︎</span>
            <span v-else class="choice__checker" />
          </span>
          <span class="choice__text">
            <span class="choice__name">{{ GAME_TITLE[g.id] }}</span>
            <span class="choice__note">{{ g.note }}</span>
          </span>
          <span class="choice__tick" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 21 8 8 15-17" /></svg>
          </span>
        </button>
      </div>
    </section>

    <section v-else-if="step === 1" class="step" data-testid="welcome-levels" aria-labelledby="step-title">
      <h1 id="step-title" ref="titleEl" tabindex="-1" class="title">Правила уже знаете?</h1>
      <p class="lead">Если знаете — сдайте экзамен по правилам: 10 задач, и путь сразу перейдёт к тактике.</p>
      <fieldset v-for="id in games" :key="id" class="level" :data-game="id">
        <legend class="level__game">{{ GAME_TITLE[id] }}</legend>
        <div class="level__options">
          <button type="button" class="option" :aria-pressed="levelOf(id) === 'new'" @click="setLevel(id, 'new')">
            <span class="option__name">Учу с нуля</span>
            <span class="option__note">начнём с правил</span>
          </button>
          <button type="button" class="option" :aria-pressed="levelOf(id) === 'rules'" @click="setLevel(id, 'rules')">
            <span class="option__name">Правила знаю</span>
            <span class="option__note">начну с экзамена</span>
          </button>
        </div>
      </fieldset>
    </section>

    <section v-else-if="step === 2" class="step" data-testid="welcome-goal" aria-labelledby="step-title">
      <h1 id="step-title" ref="titleEl" tabindex="-1" class="title">Цель недели</h1>
      <p class="lead">Сколько дней в неделю заниматься. Хватит и 10–15 минут: урок или несколько задач.</p>
      <div class="goals" role="group" aria-label="Дней в неделю">
        <button
          v-for="n in GOALS"
          :key="n"
          type="button"
          class="goal"
          :aria-pressed="weekGoal === n"
          :aria-label="goalText(n)"
          @click="weekGoal = n"
        >
          {{ n }}
        </button>
      </div>
      <p class="goal-text" aria-live="polite">{{ goalText(weekGoal) }}</p>
    </section>

    <section v-else class="step" data-testid="welcome-done" aria-labelledby="step-title">
      <h1 id="step-title" ref="titleEl" tabindex="-1" class="title">Всё готово</h1>
      <ul class="summary">
        <li v-for="line in summary" :key="line">{{ line }}</li>
        <li>Цель: {{ goalText(weekGoal) }}</li>
      </ul>
      <div v-if="!installed" class="install" data-testid="welcome-install">
        <h2 class="install__title">Сначала поставьте на главный экран</h2>
        <p class="install__text">
          Прогресс хранится только на этом телефоне. Начатое во вкладке браузера iPhone может не перенести в установленное
          приложение — лучше поставить его сейчас.
        </p>
        <p class="install__text">Safari: «Поделиться» → «На экран „Домой“». Chrome: меню → «Установить приложение».</p>
      </div>
      <p class="hint">Игры и цель можно поменять во вкладке «Прогресс».</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>

    <div class="bar">
      <div class="bar__inner">
        <button v-if="step > 0" type="button" class="btn btn--white" @click="back">Назад</button>
        <button v-else type="button" class="btn btn--white" data-testid="welcome-skip" @click="skip">Пропустить</button>
        <button v-if="step < STEPS.length - 1" type="button" class="btn btn--green" :disabled="!canGoOn" data-testid="welcome-next" @click="next">
          Дальше
        </button>
        <button v-else type="button" class="btn btn--green" :disabled="saving" data-testid="welcome-start" @click="finish">Начать</button>
      </div>
    </div>
  </main>
</template>

<style scoped>
.welcome {
  max-width: 640px;
  min-height: calc(100dvh - 72px);
  box-sizing: border-box;
  margin: 0 auto;
  padding: 20px var(--page-pad) 0;
  padding-left: calc(var(--page-pad) + env(safe-area-inset-left));
  padding-right: calc(var(--page-pad) + env(safe-area-inset-right));
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* Кружки шагов — как в уроке (Lesson.dc.html) */
.dots {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  gap: 8px;
}

.dot {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 900;
  font-size: 15px;
  background: var(--c-card);
  color: var(--c-ink-2);
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
}

.dot--done {
  background: var(--c-green);
  color: var(--c-green-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-green-edge);
}

.dot--now {
  background: var(--c-yellow);
  color: var(--c-yellow-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-yellow-edge);
}

.step {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.title {
  margin: 0;
  font-size: clamp(28px, 6vw, 40px);
  font-weight: 900;
  line-height: 1.1;
}

.title:focus {
  outline: none;
}

.lead {
  margin: 0;
  font-size: 17px;
  color: var(--c-ink-2);
}

/* Карточки игр — карточка Puzzle.dc.html, выбранная — фиолетовая рамка вкладки */
.choices {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.choice {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 16px 18px;
  text-align: left;
  font: inherit;
  color: var(--c-ink);
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
  cursor: pointer;
}

.choice[aria-pressed='true'] {
  background: var(--c-purple-soft);
  border-color: var(--c-purple);
  box-shadow: 0 var(--edge-tab) 0 var(--c-purple-edge);
}

.choice:active {
  transform: translateY(var(--edge-tab));
  box-shadow: none;
}

.choice__disc {
  flex: none;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  display: grid;
  place-items: center;
}

.choice--chess .choice__disc {
  background: var(--c-purple);
  color: var(--c-purple-ink);
}

.choice--russian .choice__disc {
  background: var(--c-yellow-soft);
  color: var(--c-yellow);
}

.choice--international .choice__disc {
  background: var(--c-locked);
  color: var(--c-dark);
}

.choice__glyph {
  font-size: 34px;
  line-height: 1;
  font-family: 'Segoe UI Symbol', 'Apple Symbols', 'Noto Sans Symbols 2', 'DejaVu Sans', sans-serif;
}

.choice__checker {
  width: 60%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: currentColor;
  box-shadow: inset 0 0 0 4px var(--c-disc-shine);
}

.choice--russian .choice__checker {
  box-shadow: inset 0 0 0 var(--line) var(--c-yellow-edge);
}

.choice__text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.choice__name {
  font-size: 20px;
  font-weight: 900;
  line-height: 1.15;
}

.choice__note {
  font-size: 15px;
  color: var(--c-ink-2);
}

.choice__tick {
  flex: none;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: var(--line) solid var(--c-card-line);
  color: transparent;
  box-sizing: border-box;
}

.choice[aria-pressed='true'] .choice__tick {
  background: var(--c-green);
  border-color: var(--c-green-edge);
  color: var(--c-green-ink);
}

/* Уровень по каждой игре — два «толстых» переключателя */
.level {
  margin: 0;
  padding: 18px;
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
  background: var(--c-card);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.level__game {
  float: left;
  padding: 0;
  font-size: 19px;
  font-weight: 900;
}

.level__options {
  clear: both;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.option {
  min-height: 64px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  font: inherit;
  text-align: left;
  color: var(--c-ink);
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-button);
  cursor: pointer;
}

.option[aria-pressed='true'] {
  background: var(--c-purple-soft);
  border-color: var(--c-purple);
}

.option__name {
  font-weight: 900;
}

.option__note {
  font-size: 14px;
  color: var(--c-ink-2);
}

/* Цель недели — кружки дней */
.goals {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.goal {
  width: var(--tap);
  height: var(--tap);
  border-radius: 50%;
  font: inherit;
  font-size: 18px;
  font-weight: 900;
  color: var(--c-ink);
  background: var(--c-card);
  border: 0;
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
  cursor: pointer;
}

.goal[aria-pressed='true'] {
  background: var(--c-green);
  color: var(--c-green-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-green-edge);
}

.goal-text {
  margin: 0;
  font-size: 22px;
  font-weight: 900;
  color: var(--c-green-deep);
}

.summary {
  margin: 0;
  padding-left: 22px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 18px;
}

/* Совет об установке — жёлтая заметка Puzzle.dc.html */
.install {
  padding: 18px 20px;
  border-radius: var(--r-note);
  background: var(--c-yellow-soft-2);
  border: var(--line) solid var(--c-yellow);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.install__title {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
}

.install__text,
.hint {
  margin: 0;
  font-size: 15px;
}

.hint {
  color: var(--c-ink-2);
}

.error {
  margin: 0;
  color: var(--c-coral-edge);
}

/* Липкий ряд кнопок — как в уроке */
.bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  margin: 0 calc(-1 * var(--page-pad) - env(safe-area-inset-right)) 0 calc(-1 * var(--page-pad) - env(safe-area-inset-left));
  padding: 12px calc(var(--page-pad) + env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom))
    calc(var(--page-pad) + env(safe-area-inset-left));
  background: var(--c-page);
  border-top: var(--line) solid var(--c-card-line);
}

.bar__inner {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.bar__inner .btn {
  flex: 1;
}

.bar__inner .btn:disabled {
  opacity: 0.5;
  cursor: default;
  transform: none;
}
</style>
