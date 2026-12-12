// Поддельный UCI-движок для тестов обёртки stockfish.ts (модуль E).
// Позиция 'HANG' — не отвечает на go (проверка таймаута); 'EXIT' — процесс падает на go.
// Любая другая позиция — одна строка info и bestmove e2e4.
import { createInterface } from 'node:readline';

let fen = '';
const out = (s) => process.stdout.write(`${s}\n`);
createInterface({ input: process.stdin }).on('line', (line) => {
  if (line === 'uci') out('id name Stockfish 19 (fake)\nuciok');
  else if (line === 'isready') out('readyok');
  else if (line.startsWith('position fen ')) fen = line.slice('position fen '.length);
  else if (line.startsWith('go')) {
    if (fen === 'HANG') return;
    if (fen === 'EXIT') process.exit(3);
    out('info depth 1 seldepth 1 multipv 1 score cp 12 nodes 1 pv e2e4\nbestmove e2e4');
  } else if (line === 'quit') process.exit(0);
});
