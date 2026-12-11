<script setup lang="ts">
import { computed } from 'vue';
import ChessBoard from '../../chess/ChessBoard.vue';
import { ChessPosition } from '../../chess/position';
import DraughtsBoard from '../../draughts/ui/DraughtsBoard.vue';
import { parseFen } from '../../draughts/index';
import type { ReportItem } from '../../content/types';
import { CHECK_TEXT, RESULT_TEXT, STATUS_TEXT } from './report-data';

/** Один шаг урока в отчёте: позиция на доске, вердикт и причина по каждой проверке. */
const props = defineProps<{ item: ReportItem }>();

/** Позицию разбираем осторожно: в отчёт может попасть и нелегальная (тогда V2 её и отметит). */
const board = computed(() => {
  const { game, position } = props.item;
  try {
    if (game === 'chess') return { kind: 'chess' as const, position: ChessPosition.fromFen(position.value) };
    return { kind: 'draughts' as const, position: parseFen(game, position.value) };
  } catch (e) {
    return { kind: 'error' as const, message: e instanceof Error ? e.message : String(e) };
  }
});

const label = computed(() => `Позиция шага ${props.item.step}: ${props.item.title}`);
</script>

<template>
  <article class="step" :data-ref="item.ref" :data-status="item.status">
    <div class="board">
      <ChessBoard
        v-if="board.kind === 'chess'"
        :position="board.position"
        :marks="item.marks ?? {}"
        :interactive="false"
        :label="label"
      />
      <DraughtsBoard
        v-else-if="board.kind === 'draughts'"
        :position="board.position"
        :marks="item.marks ?? {}"
        :interactive="false"
        :label="label"
      />
      <p v-else class="bad-pos">Позицию не нарисовать: {{ board.message }}</p>
    </div>

    <div class="info">
      <div class="head">
        <span class="num">Шаг {{ item.step }}</span>
        <span class="badge" :class="`badge--${item.status}`">{{ STATUS_TEXT[item.status] }}</span>
      </div>
      <h3 class="title">{{ item.title }}</h3>
      <ul class="checks">
        <li v-for="c in item.checks" :key="c.id" class="check" :class="`check--${c.result}`">
          <div class="check__head">
            <span>{{ CHECK_TEXT[c.id] ?? c.id }}:</span>
            <strong>{{ RESULT_TEXT[c.result] ?? c.result }}</strong>
          </div>
          <div v-if="c.note" class="check__note">{{ c.note }}</div>
          <div v-if="c.by" class="check__by">{{ c.by }}</div>
        </li>
      </ul>
    </div>
  </article>
</template>

<style scoped>
.step {
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-start;
  padding: 18px;
  background: var(--c-card);
  border: var(--line) solid var(--c-card-line);
  border-radius: var(--r-card);
}

.step[data-status='failed'] {
  border-color: var(--c-coral-soft-line);
}

.board {
  flex: 1 1 240px;
  max-width: 340px;
  min-width: 0;
}

.info {
  flex: 1 1 260px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.num {
  font-size: var(--fs-small);
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--c-ink-2);
}

.badge {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: var(--r-tag);
  font-size: var(--fs-small);
  font-weight: 900;
}

.badge--passed {
  background: var(--c-green-soft);
  color: var(--c-green-deep);
}

.badge--failed {
  background: var(--c-coral-soft);
  color: var(--c-coral-ink);
}

.badge--unverifiable {
  background: var(--c-yellow-soft);
  color: var(--c-yellow-soft-ink);
}

.badge--pending {
  background: var(--c-locked);
  color: var(--c-ink-2);
}

.title {
  margin: 0;
  font-size: 20px;
  line-height: 1.2;
}

.checks {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.check {
  padding: 8px 12px;
  border-radius: var(--r-menu);
  background: var(--c-page);
}

.check__head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.check--fail {
  background: var(--c-coral-soft);
}

.check--unverifiable {
  background: var(--c-yellow-soft-2);
}

.check__note {
  margin-top: 4px;
  font-size: 15px;
}

.check__by {
  margin-top: 2px;
  font-size: 13px;
  color: var(--c-ink-2);
}

.bad-pos {
  margin: 0;
  color: var(--c-coral-ink);
}
</style>
