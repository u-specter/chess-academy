<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import PageShell from '../../components/PageShell.vue';
import ChessBoard from '../../chess/ChessBoard.vue';
import DraughtsBoard from '../../draughts/ui/DraughtsBoard.vue';
import { CHESS_THEMES, type ChessTheme } from '../../board/themes';
import { LAB_GAMES, modesOf, type LabGame, type LabMode } from './board-lab';
import LabPanel from './LabPanel.vue';
import { useLab } from './useLab';

/** Служебный экран вех M1–M2: доска, ввод ходов, правила шахмат и шашек, позиции задач из макета. */
const game = ref<LabGame>('chess');
const mode = shallowRef<LabMode>(modesOf('chess')[0]!);
const theme = ref<ChessTheme>('wood');
const showHint = ref(false);
const showSolution = ref(false);

const lab = useLab(mode);
const { chess, draughts, message, verdict, wrongMove, moveList, status, finished } = lab;
const modes = computed(() => modesOf(game.value));

function pickGame(g: LabGame): void {
  game.value = g;
  mode.value = modesOf(g)[0]!;
}

function reset(): void {
  showHint.value = false;
  showSolution.value = false;
  lab.reset();
}

watch(mode, reset);

const boardLabel = computed(() =>
  game.value === 'chess' ? 'Шахматная доска' : game.value === 'russian' ? 'Доска 8 на 8, русские шашки' : 'Доска 10 на 10, международные шашки',
);
</script>

<template>
  <PageShell title="Доска">
    <div class="tabs" role="group" aria-label="Игра">
      <button
        v-for="g in LAB_GAMES"
        :key="g.id"
        type="button"
        class="tab-btn"
        :aria-pressed="g.id === game"
        @click="pickGame(g.id)"
      >
        {{ g.label }}
      </button>
    </div>
    <div class="modes" role="group" aria-label="Режим">
      <button
        v-for="m in modes"
        :key="m.id"
        type="button"
        class="mode-btn"
        :aria-pressed="m.id === mode.id"
        @click="mode = m"
      >
        {{ m.label }}
      </button>
    </div>

    <div class="layout">
      <div class="board-col">
        <ChessBoard
          v-if="chess"
          :position="chess"
          :theme="theme"
          :interactive="!finished"
          :label="boardLabel"
          @played="lab.onChessPlayed"
        />
        <DraughtsBoard
          v-else-if="draughts"
          :position="draughts"
          :interactive="!finished"
          :label="boardLabel"
          @played="lab.onDraughtsPlayed"
          @rejected="lab.onRejected"
        />
      </div>

      <LabPanel
        v-model:hint="showHint"
        v-model:solution="showSolution"
        :mode="mode"
        :status="status"
        :move-list="moveList"
        :verdict="verdict"
        :wrong-move="wrongMove"
        :message="message"
        @reset="reset"
      >
        <div v-if="game === 'chess'" class="themes" role="group" aria-label="Тема доски">
          <span class="muted">Тема доски:</span>
          <button
            v-for="t in CHESS_THEMES"
            :key="t.id"
            type="button"
            class="mode-btn"
            :aria-pressed="t.id === theme"
            @click="theme = t.id"
          >
            {{ t.label }}
          </button>
        </div>
      </LabPanel>
    </div>
  </PageShell>
</template>

<style scoped>
/* Вкладки игр и раскладка — из design/screens/Puzzle.dc.html */
.tabs,
.modes,
.themes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.modes {
  margin-top: -8px;
}

.tab-btn {
  min-height: 48px;
  padding: 0 18px;
  border: 0;
  border-radius: var(--r-button);
  background: var(--c-card);
  color: var(--c-ink);
  font-weight: 900;
  box-shadow: 0 var(--edge-tab) 0 var(--c-card-line);
  cursor: pointer;
}

.tab-btn[aria-pressed='true'] {
  background: var(--c-purple);
  color: var(--c-purple-ink);
  box-shadow: 0 var(--edge-tab) 0 var(--c-purple-edge);
}

.mode-btn {
  min-height: var(--tap);
  padding: 0 14px;
  border: 0;
  border-radius: var(--r-menu);
  background: transparent;
  color: var(--c-ink-2);
  font-weight: 800;
  cursor: pointer;
}

.mode-btn[aria-pressed='true'] {
  background: var(--c-purple-soft);
  color: var(--c-purple-edge);
}

.layout {
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
  align-items: flex-start;
}

.board-col {
  flex: 1 1 380px;
  min-width: 0;
  max-width: 540px;
  padding-bottom: 8px;
}

.muted {
  font-size: 16px;
  color: var(--c-ink-2);
}
</style>
