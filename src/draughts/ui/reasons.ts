import type { Color, IllegalReason } from '../types';

/** Объяснение для ученика, почему тап не стал ходом. */
export function reasonText(reason: IllegalReason | 'ambiguous', turn: Color): string {
  switch (reason) {
    case 'not-your-piece':
      return turn === 'white' ? 'Сейчас ход белых.' : 'Сейчас ход чёрных.';
    case 'must-capture':
      return 'Бить обязательно: найдите шашку, которая может взять.';
    case 'majority':
      return 'Правило большинства: нужно взять больше всего шашек.';
    case 'blocked':
      return 'Так пойти нельзя.';
    case 'ambiguous':
      return 'Сюда можно прийти разными путями — отмечайте поля по одному.';
  }
}
