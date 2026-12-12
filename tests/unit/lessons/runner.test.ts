import { describe, expect, it } from 'vitest';
import type { Lesson, LessonStep } from '../../../src/content/types';
import { legalSequences, moveToText } from '../../../src/draughts/index';
import type { Position } from '../../../src/draughts/types';
import { applyStepReply, nextStepSquares, playStep, startStep, type StepInput, type StepRun } from '../../../src/lessons/runner';
import T06 from '../../../src/content/data/lessons/chess.T06.L1.json';
import RO3 from '../../../src/content/data/lessons/russian.RO3.L1.json';
import MO3 from '../../../src/content/data/lessons/international.MO3.L1.json';
import MOCKUP from '../../../src/content/data/lessons/chess.T02.mockup.json';

const t06 = T06 as unknown as Lesson;
const ro3 = RO3 as unknown as Lesson;
const mo3 = MO3 as unknown as Lesson;
const mockup = MOCKUP as unknown as Lesson;

function step(lesson: Lesson, n: number): LessonStep {
  const s = lesson.steps.find((x) => x.n === n);
  if (!s) throw new Error(`нет шага ${n}`);
  return s;
}

function chess(run: StepRun, uci: string): StepInput {
  if (run.board.game !== 'chess') throw new Error('не шахматы');
  const move = run.board.position.playUci(uci);
  if (!move) throw new Error(`нелегально: ${uci}`);
  return { game: 'chess', move };
}

function draughts(run: StepRun, text: string): StepInput {
  if (run.board.game === 'chess') throw new Error('не шашки');
  const pos: Position = run.board.position;
  const move = legalSequences(pos).find((m) => moveToText(pos.variant, m, 'algebraic') === text);
  if (!move) throw new Error(`нелегально: ${text}`);
  return { game: run.board.game, move };
}

describe('шаг урока: шахматы', () => {
  it('верный ход в один ход проходит шаг', () => {
    const run = startStep('chess', step(t06, 1));
    expect(run.side).toBe('w');
    expect(run.done).toBe(false);
    const r = playStep(run, chess(run, 'd1d8'));
    expect(r.kind).toBe('correct');
    if (r.kind !== 'correct') return;
    expect(r.run.done).toBe(true);
    expect(r.reply).toBe(false);
    expect(r.run.shown).toEqual(['Лd8#']);
  });

  it('типичная ошибка опровергается ответом из урока', () => {
    const run = startStep('chess', step(t06, 1));
    const r = playStep(run, chess(run, 'd1d7'));
    expect(r.kind).toBe('mistake');
    if (r.kind !== 'mistake') return;
    expect(r.moveText).toBe('Лd7');
    expect(r.replyText).toBe('Фa1+');
    expect(r.text).toMatch(/Фa1/);
    expect(r.refuted?.game).toBe('chess');
  });

  it('ход не из урока — просто «не то», позиция не меняется', () => {
    const run = startStep('chess', step(t06, 1));
    const r = playStep(run, chess(run, 'g1f1'));
    expect(r).toEqual({ kind: 'wrong', moveText: 'Крf1' });
  });

  it('мат в 2: ответ соперника, затем мат', () => {
    let run = startStep('chess', step(t06, 4));
    expect(nextStepSquares(run)).toEqual(['b1', 'b8']);
    const first = playStep(run, chess(run, 'b1b8'));
    expect(first.kind).toBe('correct');
    if (first.kind !== 'correct') return;
    expect(first.reply).toBe(true);
    expect(first.run.done).toBe(false);
    run = applyStepReply(first.run);
    expect(run.line).toEqual(['b1b8', 'd7d8']);
    expect(run.done).toBe(false);
    const mate = playStep(run, chess(run, 'b8d8'));
    expect(mate.kind === 'correct' && mate.run.done).toBe(true);
  });

  it('другой матующий ход тоже засчитывается', () => {
    // Позиция шага 1 урока T06: Лd8# — единственный мат; проверяем механизм на шаге с двумя матами.
    const custom: LessonStep = { ...step(t06, 1), position: { format: 'fen', value: '6k1/5ppp/8/8/8/8/5PPP/R2R2K1 w - - 0 1' } };
    const run = startStep('chess', custom);
    const r = playStep(run, chess(run, 'a1a8'));
    expect(r.kind === 'correct' && r.run.done).toBe(true);
  });

  it('ошибка засчитывается только с начальной позиции шага', () => {
    const first = playStep(startStep('chess', step(t06, 4)), chess(startStep('chess', step(t06, 4)), 'b1b8'));
    if (first.kind !== 'correct') throw new Error('ожидался верный ход');
    const run = applyStepReply(first.run);
    expect(playStep(run, chess(run, 'g1h2')).kind).toBe('wrong');
  });

  it('шаг без линий решения пройден сразу', () => {
    const run = startStep('chess', step(mockup, 3));
    expect(run.done).toBe(true);
    expect(nextStepSquares(run)).toEqual([]);
  });

  it('после прохождения ходы не принимаются', () => {
    const run = startStep('chess', step(mockup, 3));
    if (run.board.game !== 'chess') throw new Error('не шахматы');
    const pieces = Object.keys(run.board.position.pieces()) as Parameters<typeof run.board.position.targets>[0][];
    const from = pieces.find((sq) => run.board.game === 'chess' && run.board.position.targets(sq).length > 0)!;
    const to = run.board.position.targets(from)[0]!;
    expect(playStep(run, chess(run, `${from}${to}`)).kind).toBe('wrong');
  });
});

describe('шаг урока: русские шашки', () => {
  it('обязательное взятие проходит шаг', () => {
    const run = startStep('russian', step(ro3, 1));
    const r = playStep(run, draughts(run, 'e3:c5'));
    expect(r.kind === 'correct' && r.run.done).toBe(true);
  });

  it('линия кончается ответом соперника: шаг пройден после ответа', () => {
    const run = startStep('russian', step(ro3, 5));
    const r = playStep(run, draughts(run, 'c3:e5'));
    expect(r.kind).toBe('correct');
    if (r.kind !== 'correct') return;
    expect(r.reply).toBe(true);
    expect(r.run.done).toBe(false);
    const after = applyStepReply(r.run);
    expect(after.done).toBe(true);
    expect(after.line).toEqual(['c3:e5', 'f6:d4']);
  });

  it('ошибка с ответом соперника опровергается', () => {
    const run = startStep('russian', step(ro3, 4));
    const r = playStep(run, draughts(run, 'h4-g5'));
    expect(r.kind).toBe('mistake');
    if (r.kind !== 'mistake') return;
    expect(r.replyText).toBe('h6:f4:h2');
    expect(r.refuted).not.toBeNull();
  });

  it('запись хода для показа — официальная', () => {
    const run = startStep('russian', step(ro3, 4));
    const r = playStep(run, draughts(run, 'g3-f4'));
    expect(r.kind === 'correct' && r.run.shown).toEqual(['g3-f4']);
  });
});

describe('шаг урока: международные шашки', () => {
  it('годится любая из двух линий', () => {
    for (const move of ['d4:f6', 'f4:d6']) {
      const run = startStep('international', step(mo3, 4));
      const r = playStep(run, draughts(run, move));
      expect(r.kind === 'correct' && r.run.done).toBe(true);
    }
  });

  it('правило большинства: взятие по пути, который бьёт больше, проходит', () => {
    const run = startStep('international', step(mo3, 1));
    const r = playStep(run, draughts(run, 'e5:g7:e9'));
    expect(r.kind === 'correct' && r.run.done).toBe(true);
    if (r.kind === 'correct') expect(r.run.shown[0]).toMatch(/^\d+x\d+$/);
  });

  it('подсказка «Показать ход» — все поля пути', () => {
    expect(nextStepSquares(startStep('international', step(mo3, 1)))).toEqual(['e5', 'g7', 'e9']);
  });
});

describe('все уроки, прошедшие проверку, проходятся по своим линиям', () => {
  for (const lesson of [t06, ro3, mo3]) {
    it(lesson.id, () => {
      for (const s of lesson.steps) {
        for (const e of s.expected) {
          let run = startStep(lesson.game, s);
          for (let i = 0; i < e.line.length; i += 2) {
            const text = e.line[i]!;
            const r = playStep(run, run.board.game === 'chess' ? chess(run, text) : draughts(run, text));
            expect(r.kind, `${lesson.id}#${s.n} ход ${text}`).toBe('correct');
            if (r.kind !== 'correct') return;
            run = r.reply ? applyStepReply(r.run) : r.run;
          }
          expect(run.done, `${lesson.id}#${s.n}`).toBe(true);
        }
      }
    });
  }
});
