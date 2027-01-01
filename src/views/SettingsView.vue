<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import AppIcon from '../components/AppIcon.vue';
import PageShell from '../components/PageShell.vue';
import ProgressFile from '../components/ProgressFile.vue';
import WeekGoalPicker from '../components/WeekGoalPicker.vue';
import ChessBoard from '../chess/ChessBoard.vue';
import { ChessPosition } from '../chess/position';
import type { ChessTheme } from '../board/themes';
import { progressStore, refreshStats } from '../lib/progress';
import { settings, updateSettings } from '../lib/settings';
import { previewSound } from '../lib/sound';
import { weekGoalText } from '../lib/week-goal';
import { WEEK_GOAL } from '../progress/activity';
import { now } from '../progress/clock';
import type { Profile } from '../progress/types';
import type { GameId } from '../puzzles/types';
import SettingSwitch from './settings/SettingSwitch.vue';
import ThemePicker from './settings/ThemePicker.vue';

/**
 * Настройки (M7, экран 2; 07 Q3). Макета нет — собрано из карточек, «толстых» кнопок и переключателей
 * из токенов DESIGN.md. Тема, координаты и звук — на этом устройстве (lib/settings), цель недели — в профиле
 * прогресса и попадает в файл.
 */
const ALL_GAMES: readonly GameId[] = ['chess', 'russian', 'international'];

/** Позиция для превью — задача из макета (Puzzle.dc.html): видно и тему, и координаты. */
const PREVIEW = ChessPosition.fromFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');

const notWritten = ref(false);

function change(patch: Parameters<typeof updateSettings>[0]): void {
  notWritten.value = !updateSettings(patch);
}

const theme = computed<ChessTheme>({
  get: () => settings.value.boardTheme,
  set: (boardTheme) => change({ boardTheme }),
});

const coordinates = computed<boolean>({
  get: () => settings.value.coordinates,
  set: (value) => change({ coordinates: value }),
});

const sound = computed<boolean>({
  get: () => settings.value.sound,
  set: (value) => {
    change({ sound: value });
    if (value) void previewSound();
  },
});

// Цель недели — в профиле. Сохранения идут по очереди: после быстрых нажатий остаётся последнее.
const goal = ref(WEEK_GOAL);
const goalReady = ref(false);
const goalNote = ref('');
const goalError = ref('');
/** Последняя цель, которая точно записана, — к ней откатываемся при ошибке. */
let savedGoal = WEEK_GOAL;
let saving: Promise<void> = Promise.resolve();

async function loadGoal(): Promise<void> {
  try {
    const profile = await (await progressStore()).profile();
    goal.value = profile?.weekGoal ?? WEEK_GOAL;
    savedGoal = goal.value;
    goalReady.value = true;
  } catch (e) {
    goalError.value = `Цель недели недоступна: ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function saveGoal(weekGoal: number): Promise<void> {
  const store = await progressStore();
  const current = await store.profile();
  // Знакомство пропустили — профиля нет. Новый профиль «все игры, уровень не выбран» ведёт себя так же, как его отсутствие.
  const base: Profile = current ?? { games: ALL_GAMES, levels: {}, weekGoal, at: now().getTime() };
  await store.saveProfile({ ...base, weekGoal });
}

function setGoal(n: number): void {
  goal.value = n;
  goalNote.value = '';
  goalError.value = '';
  saving = saving.then(async () => {
    try {
      await saveGoal(n);
      savedGoal = n;
      if (goal.value !== n) return;
      goalError.value = '';
      goalNote.value = `Сохранено: ${weekGoalText(n)}.`;
    } catch (e) {
      // Откат только если ученик не выбрал другое, пока сохраняли; откат — к записанному, а не к прошлому нажатию
      if (goal.value !== n) return;
      goal.value = savedGoal;
      goalNote.value = '';
      goalError.value = `Не удалось сохранить цель: ${e instanceof Error ? e.message : String(e)}`;
    }
  });
}

async function onImported(): Promise<void> {
  goalNote.value = '';
  await loadGoal();
  await refreshStats().catch(() => undefined);
}

onMounted(loadGoal);
</script>

<template>
  <PageShell title="Настройки" lead="Доска, звук, цель недели и файл прогресса.">
    <template #actions>
      <RouterLink to="/progress" class="btn btn--white back" data-testid="settings-back">
        <AppIcon name="back" :size="20" />
        Прогресс
      </RouterLink>
    </template>

    <div class="columns">
      <div class="col">
        <section class="card" aria-labelledby="board-title" data-testid="settings-board">
          <h2 id="board-title" class="card__title">Доска</h2>
          <div class="board-row">
            <div class="preview">
              <ChessBoard :position="PREVIEW" label="Пример доски с выбранной темой" :interactive="false" />
            </div>
            <div class="board-choices">
              <h3 class="card__sub">Тема шахматной доски</h3>
              <ThemePicker v-model="theme" />
              <p class="muted">У шашек одна доска — зелёная.</p>
            </div>
          </div>
          <SettingSwitch
            v-model="coordinates"
            data-testid="setting-coordinates"
            title="Координаты"
            note="Буквы и цифры на краю доски, на доске 10×10 — номера полей"
          />
        </section>

        <section class="card" aria-labelledby="sound-title" data-testid="settings-sound">
          <h2 id="sound-title" class="card__title">Звук</h2>
          <SettingSwitch
            v-model="sound"
            data-testid="setting-sound"
            title="Звук ходов"
            note="Стук хода и взятия. На iPhone молчит в беззвучном режиме."
          />
        </section>

        <p v-if="notWritten" class="error" role="alert">
          Настройку не удалось запомнить: браузер не даёт сохранять данные. Она действует, пока приложение открыто.
        </p>
        <p class="muted">Тема, координаты и звук хранятся на этом устройстве и в файл прогресса не входят.</p>
      </div>

      <div class="col">
        <section class="card" aria-labelledby="goal-title" data-testid="settings-goal">
          <h2 id="goal-title" class="card__title">Цель недели</h2>
          <p class="muted">Сколько дней в неделю заниматься. Видна на «Сегодня» и в «Прогрессе».</p>
          <WeekGoalPicker :model-value="goal" :disabled="!goalReady" @update:model-value="setGoal" />
          <p v-if="goalNote" class="ok" role="status">{{ goalNote }}</p>
          <p v-if="goalError" class="error" role="alert">{{ goalError }}</p>
        </section>

        <section class="card" aria-labelledby="file-title" data-testid="settings-file">
          <h2 id="file-title" class="card__title">Файл прогресса</h2>
          <p class="muted">
            Прогресс хранится только на этом устройстве, а на iPhone его можно потерять. Сохраняйте файл время от
            времени — из него прогресс загружается обратно или на другом устройстве.
          </p>
          <ProgressFile @imported="onImported" />
        </section>

        <section class="card" aria-labelledby="games-title" data-testid="settings-games">
          <h2 id="games-title" class="card__title">Игры и уровень</h2>
          <p class="muted">Какие игры учить и с чего начать в каждой — выбор из знакомства.</p>
          <RouterLink to="/welcome" class="btn btn--white link-btn" data-testid="welcome-again">
            Пройти знакомство заново
          </RouterLink>
        </section>

        <section class="card" aria-labelledby="about-title" data-testid="settings-about">
          <h2 id="about-title" class="card__title">О приложении</h2>
          <p class="muted">Откуда задачи и уроки, чьи фигуры и шрифт, какие библиотеки внутри.</p>
          <RouterLink to="/licenses" class="btn btn--white link-btn" data-testid="open-licenses">Лицензии и источники</RouterLink>
        </section>
      </div>
    </div>
  </PageShell>
</template>

<style scoped>
.columns {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 24px;
}

.col {
  flex: 1 1 380px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.card__title,
.card__sub {
  margin: 0;
}

.card__title {
  font-size: 24px;
}

.card__sub {
  font-size: 18px;
}

.board-row {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
}

.preview {
  flex: 1 1 200px;
  max-width: 260px;
  padding-bottom: var(--edge-node);
}

.board-choices {
  flex: 1 1 240px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.muted,
.ok,
.error {
  margin: 0;
  font-size: 16px;
  color: var(--c-ink-2);
}

.ok {
  color: var(--c-green-deep);
}

.error {
  padding: 12px 14px;
  border: var(--line) solid var(--c-coral-soft-line);
  border-radius: var(--r-menu);
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}

.back {
  gap: 6px;
  padding: 0 20px 0 14px;
  margin-bottom: var(--edge-button);
}

.link-btn {
  align-self: flex-start;
  margin-bottom: var(--edge-button);
}
</style>
