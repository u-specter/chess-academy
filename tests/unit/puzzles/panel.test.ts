import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import PuzzlePanel from '../../../src/views/puzzles/PuzzlePanel.vue';
import { startRun } from '../../../src/puzzles/runner';
import type { ChessPuzzle } from '../../../src/puzzles/types';

// Задача Lichess 00Mbv (CC0), research/04 §2.1
const PUZZLE: ChessPuzzle = {
  id: 'lichess:00Mbv',
  game: 'chess',
  fen: '2k2b1r/pp3ppp/1n6/BN2p1P1/2Q1Nn1P/8/PP3P2/2KR4 b - - 0 24',
  moves: ['b6c4', 'd1d8'],
  rating: 1463,
  motif: 'mateIn1',
  themes: ['mate', 'mateIn1', 'middlegame', 'oneMove', 'operaMate'],
  source: { kind: 'lichess' },
};

function panel(over: Record<string, unknown> = {}) {
  return mount(PuzzlePanel, {
    props: {
      run: startRun(PUZZLE), counter: 'Задача 1 из 10', revanche: false, hintLevel: 0, wrongText: '', ruleMessage: '',
      replying: false, recorded: null, finished: false, busy: false, ...over,
    },
  });
}

describe('панель задачи', () => {
  it('второй клик двойного тапа по «Следующая» не листает дальше', async () => {
    const w = panel();
    const next = w.findAll('button').find((b) => b.text() === 'Следующая')!;
    await next.trigger('click', { detail: 1 });
    await next.trigger('click', { detail: 2 });
    expect(w.emitted('next')).toHaveLength(1);
  });

  it('тема скрыта до решения и не склоняется по роду', () => {
    expect(panel().get('[data-testid="theme"]').text()).toBe('Тема откроется после решения');
    const solved = panel({ run: { ...startRun(PUZZLE), done: true }, finished: true });
    expect(solved.get('[data-testid="solved"]').text()).toContain('Тема: мат в 1 ход');
  });

  it('во время ответа соперника подсказка недоступна', () => {
    const hint = panel({ replying: true }).findAll('button').find((b) => b.text() === 'Подсказка')!;
    expect(hint.attributes('disabled')).toBeDefined();
  });
});
