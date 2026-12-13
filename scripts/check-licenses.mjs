// Белый список лицензий для пакетов, которые попадают в приложение (dependencies, без dev).
// GPL/AGPL в клиент не берём (research/08-licensing.md). Запуск: npm run licenses
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Тот же список проверяет сборка для пакетов, которые реально попали в бандл (scripts/licenses-plugin.ts).
const ALLOWED = new Set(JSON.parse(readFileSync(new URL('./license-allowlist.json', import.meta.url), 'utf8')));

const tree = JSON.parse(execFileSync('npm', ['ls', '--omit=dev', '--all', '--json', '--long'], { encoding: 'utf8' }));

const seen = new Map();
function walk(deps) {
  for (const [name, info] of Object.entries(deps ?? {})) {
    const key = `${name}@${info.version}`;
    if (seen.has(key) || !info.path) continue;
    const pkg = JSON.parse(readFileSync(join(info.path, 'package.json'), 'utf8'));
    const license = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? 'UNKNOWN';
    seen.set(key, license);
    walk(info.dependencies);
  }
}
walk(tree.dependencies);

const allowedExpr = (expr) =>
  expr
    .replace(/[()]/g, '')
    .split(/\s+OR\s+/)
    .some((alt) => alt.split(/\s+AND\s+/).every((id) => ALLOWED.has(id.trim())));

const bad = [...seen].filter(([, lic]) => !allowedExpr(lic));
console.log(`Проверено пакетов: ${seen.size}`);
if (bad.length) {
  console.error('Лицензии вне белого списка:');
  for (const [k, lic] of bad) console.error(`  ${k}: ${lic}`);
  process.exit(1);
}
console.log('Все лицензии в белом списке.');
