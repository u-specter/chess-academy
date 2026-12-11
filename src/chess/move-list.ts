/** Запись партии: «1. e4 e5 2. Кf3»; если первыми ходят чёрные — «12… Фxb2 13. Лd8#». */
export function formatMoveList(moves: readonly string[], firstToMove: 'w' | 'b', firstNumber: number): string {
  const parts: string[] = [];
  let number = firstNumber;
  let white = firstToMove === 'w';
  moves.forEach((m, i) => {
    if (white) parts.push(`${number}. ${m}`);
    else parts.push(i === 0 ? `${number}… ${m}` : m);
    if (!white) number += 1;
    white = !white;
  });
  return parts.join(' ');
}
