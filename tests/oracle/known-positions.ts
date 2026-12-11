// Синтетические позиции research/05 §3.2 (таблица a–e2) с ожидаемыми ответами — для проверки
// перевода нумерации каждого оракула. Ожидания переписаны из таблицы отчёта в нашу нумерацию
// (CONTRACT.md: 8×8 1 = b8, 29 = a1; 10×10 по FMJD 2.6). «=K» — простая закончила ход дамкой.
import type { Variant } from '../../src/draughts/types';

export interface KnownPosition {
  readonly id: string;
  readonly variant: Variant;
  /** Буквенная запись 'W:Wd4:Bc3,h8' или числовой FEN 'W:W28:B32,5' (numeric: true). */
  readonly text: string;
  readonly numeric?: boolean;
  /** Ожидаемый набор строк canonList. */
  readonly expected: readonly string[];
  /** Пункт правил / раздел отчёта. */
  readonly rule: string;
}

const E1_RU = ['13x15[19,22,27]', '13x10[19,22,27]', '13x6[19,22,27]', '13x1[19,22,27]', '13x16[19,22]', '13x12[19,22]'];
const E2_RU = ['13x22[17,18,19,26,27]=K', '13x25[17,18,19,26,27]=K', '13x29[17,18,19,26,27]=K'];

export const KNOWN_POSITIONS: readonly KnownPosition[] = [
  // (a) простая бьёт назад: d4:b2 [c3]
  { id: 'a', variant: 'russian', text: 'W:Wd4:Bc3,h8', expected: ['18x25[22]'], rule: 'Минспорт 6.1.5.3; 05 §3.2 a' },
  // (a) 10×10: 28x37 = e5:c3 [d4]
  { id: 'a', variant: 'international', text: 'W:W28:B32,5', numeric: true, expected: ['28x37[32]'], rule: 'FMJD 4.1; 05 §3.2 a' },
  // (b1) дальнобойный ход дамки a1–b2…h8
  {
    id: 'b1', variant: 'russian', text: 'W:WKa1:Ba7', rule: 'Минспорт 6.1.4.5; 05 §3.2 b1',
    expected: ['29-25', '29-22', '29-18', '29-15', '29-11', '29-8', '29-4'],
  },
  // (b1) 10×10: 46→41…5
  {
    id: 'b1', variant: 'international', text: 'W:WKa1:Ba9', rule: 'FMJD 3.9; 05 §3.2 b1',
    expected: ['46-41', '46-37', '46-32', '46-28', '46-23', '46-19', '46-14', '46-10', '46-5'],
  },
  // (b2) взятие дамкой издалека, поле за взятой по выбору: a1:e5…h8 [d4]
  {
    id: 'b2', variant: 'russian', text: 'W:WKa1:Bd4,a7', rule: 'Минспорт 6.1.5.6; 05 §3.2 b2',
    expected: ['29x15[18]', '29x11[18]', '29x8[18]', '29x4[18]'],
  },
  // (b2) 10×10: 6 полей e5…j10 [d4]
  {
    id: 'b2', variant: 'international', text: 'W:WKa1:Bd4,a9', rule: 'FMJD 4.3, 4.6; 05 §3.2 b2',
    expected: ['46x28[32]', '46x23[32]', '46x19[32]', '46x14[32]', '46x10[32]', '46x5[32]'],
  },
  // (c) 8×8 — свобода выбора: e3:c5 [d4] и e3:g5:e7 [f4,f6]
  { id: 'c', variant: 'russian', text: 'W:We3:Bd4,f4,f6', expected: ['23x14[18]', '23x7[11,19]'], rule: 'Минспорт 6.1.5.14; 05 §3.2 c' },
  // (c) 10×10 — правило большинства: только e3:g5:e7 = 38x18 [f4,f6]
  { id: 'c', variant: 'international', text: 'W:We3:Bd4,f4,f6', expected: ['38x18[23,33]'], rule: 'FMJD 4.13; 05 §3.2 c' },
  // (d) 8×8 — превращение во время взятия и бой дальше дамкой: b6:d8:g5 / b6:d8:h4 [c7,f6]
  { id: 'd', variant: 'russian', text: 'W:Wb6:Bc7,f6,h8', expected: ['9x16[6,11]=K', '9x20[6,11]=K'], rule: 'Минспорт 6.1.5.15; 05 §3.2 d' },
  // (d) 10×10 — прошла через ряд превращения, но осталась простой: 11x13 [c9,e9]
  { id: 'd', variant: 'international', text: 'W:Wb8:Bc9,e9,j10', expected: ['11x13[7,8]'], rule: 'FMJD 4.15; 05 §3.2 d' },
  // (e1) «турецкий удар»: взятые не снимаются до конца хода, d4 не берётся; строгая остановка дамки
  { id: 'e1', variant: 'russian', text: 'B:Wc3,f2,f4,d4:BKa5', expected: E1_RU, rule: 'Минспорт 6.1.5.9, 6.1.5.12, 6.1.5.17; 05 §1.3, §3.2 e1' },
  // (e2) пример Минспорта: 5 фигур, итог c3/b2/a1, шашка становится дамкой
  { id: 'e2', variant: 'russian', text: 'B:Wb4,d2,f2,f4,d4:Ba5', expected: E2_RU, rule: 'Минспорт 6.1.5.15, 6.1.5.17; 05 §3.2 e2' },
];

/** (e1) на 10×10 отчёт даёт только свойство: 5 ходов, каждый берёт 3 фигуры, d4 не берётся (05 §3.2 e1). */
export const E1_INTERNATIONAL = { text: 'B:Wc3,f2,f4,d4:BKa5', moves: 5, capturedEach: 3, notCaptured: 'd4' } as const;
