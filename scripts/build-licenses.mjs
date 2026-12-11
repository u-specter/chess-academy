// Собирает public/LICENSES.txt: источники контента, фигуры Cburnett и полные тексты лицензий
// всех пакетов, которые попадают в приложение (dependencies, без dev). Запуск: перед сборкой (npm run build).
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'public/LICENSES.txt';
const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

const HEADER = `Академия шахмат и шашек — лицензии и источники
==============================================

Шахматные задачи
----------------
База задач Lichess (https://database.lichess.org/), лицензия CC0 1.0 —
общественное достояние. Ссылка на исходную партию хранится в каждой задаче.

Шашечные задачи
---------------
Две задачи из макета приложения и упражнения, сгенерированные собственным
ядром правил шашек.
`;

function readLicenseText(dir) {
  const file = readdirSync(dir).find((f) => LICENSE_FILE.test(f));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : null;
}

function packages() {
  const tree = JSON.parse(execFileSync('npm', ['ls', '--omit=dev', '--all', '--json', '--long'], { encoding: 'utf8' }));
  const seen = new Map();
  const walk = (deps) => {
    for (const [name, info] of Object.entries(deps ?? {})) {
      const key = `${name}@${info.version}`;
      if (seen.has(key) || !info.path || !existsSync(info.path)) continue;
      const pkg = JSON.parse(readFileSync(join(info.path, 'package.json'), 'utf8'));
      const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? 'UNKNOWN';
      seen.set(key, { license, text: readLicenseText(info.path) });
      walk(info.dependencies);
    }
  };
  walk(tree.dependencies);
  return [...seen].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function section(title, body) {
  return `\n\n${'='.repeat(72)}\n${title}\n${'='.repeat(72)}\n\n${body}\n`;
}

const pieces = readFileSync('src/chess/pieces/LICENSE.md', 'utf8').replace(/^# /, '').replace(/\*\*|`/g, '');
let out = HEADER + section('Фигуры Cburnett', pieces.trim());
const missing = [];
const list = packages();
for (const [key, { license, text }] of list) {
  if (!text) missing.push(key);
  // Без файла лицензии бывают только платформенные бинарники инструментов сборки; лицензия — из их package.json.
  out += section(`${key} — ${license}`, text ?? `Лицензия ${license} (указана в package.json пакета; отдельного файла нет).`);
}
writeFileSync(OUT, out);
console.log(`${OUT}: пакетов ${list.length}, без файла лицензии: ${missing.length ? missing.join(', ') : 'нет'}`);
