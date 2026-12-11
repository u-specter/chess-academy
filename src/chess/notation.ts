/**
 * Перевод SAN (английская запись chess.js) в русскую: Кр, Ф, Л, С, К; рокировка 0-0;
 * превращение без «=»: e8=Q+ → e8Ф+. Знаки x, +, # оставляем как в SAN.
 */
const PIECE_RU: Readonly<Record<string, string>> = { K: 'Кр', Q: 'Ф', R: 'Л', B: 'С', N: 'К' };

export function sanToRu(san: string): string {
  const castle = san.match(/^O-O(-O)?([+#]?)$/);
  if (castle) return (castle[1] ? '0-0-0' : '0-0') + (castle[2] ?? '');

  const lead = san.charAt(0);
  const body = PIECE_RU[lead] ? PIECE_RU[lead] + san.slice(1) : san;
  return body.replace(/=([QRBN])/, (_, p: string) => PIECE_RU[p] ?? p);
}
