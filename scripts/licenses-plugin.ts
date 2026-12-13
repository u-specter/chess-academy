/**
 * Плагин сборки: какие npm-пакеты на самом деле попали в приложение — по модулям бандла, а не по `npm ls`
 * (тот включает инструменты сборки, которые vue-router тянет в dependencies, и бинарники платформы).
 * Пишет два файла из одного списка:
 *  - licenses.json — [{ name, version, license }] для экрана «Лицензии»;
 *  - LICENSES.txt — уведомления о сторонних материалах (08 §9 п. 2: THIRD_PARTY_NOTICES) с полными текстами.
 * Сборка падает, если у пакета нет файла лицензии или лицензия не из белого списка.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import allowlist from './license-allowlist.json' with { type: 'json' };
import { noticesHeader } from '../src/licenses/credits';
import type { ShippedPackage } from '../src/licenses/packages';

export type { ShippedPackage };

const MARK = '/node_modules/';

/** Корень пакета по id модуля: последний node_modules в пути, имя с областью (@scope/name) или без. */
export function packageRoot(id: string): string | null {
  const path = id.split('?')[0]!.replace(/\\/g, '/');
  const at = path.lastIndexOf(MARK);
  if (at < 0) return null;
  const rest = path.slice(at + MARK.length).split('/');
  const parts = rest[0]?.startsWith('@') ? 2 : 1;
  if (rest.length <= parts) return null;
  return path.slice(0, at + MARK.length) + rest.slice(0, parts).join('/');
}

type ReadManifest = (root: string) => { name?: unknown; version?: unknown; license?: unknown };

const readManifest: ReadManifest = (root) => JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;

function licenseOf(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && typeof (v as { type?: unknown }).type === 'string') return (v as { type: string }).type;
  return 'UNKNOWN';
}

/** Пакет и папка, где он лежит (вложенные копии — не в корне node_modules). */
export interface FoundPackage extends ShippedPackage {
  readonly dir: string;
}

/** Пакеты по списку id модулей: без повторов, по имени. */
export function shippedPackages(ids: Iterable<string>, read: ReadManifest = readManifest): FoundPackage[] {
  const roots = new Set<string>();
  for (const id of ids) {
    const root = packageRoot(id);
    if (root) roots.add(root);
  }
  const byKey = new Map<string, FoundPackage>();
  for (const root of roots) {
    const m = read(root);
    const name = typeof m.name === 'string' ? m.name : root.slice(root.lastIndexOf(MARK) + MARK.length);
    const version = typeof m.version === 'string' ? m.version : '';
    byKey.set(`${name}@${version}`, { name, version, license: licenseOf(m.license), dir: root });
  }
  return [...byKey.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/**
 * Сервис-воркер (vite-plugin-pwa, generateSW) собирается после бандла приложения, поэтому его пакеты
 * здесь списком. tests/e2e/licenses.spec.ts сверяет список с метками «workbox:<имя>:<версия>» в файле воркера.
 */
export const SERVICE_WORKER_PACKAGES: readonly string[] = ['workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies'];

const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

function licenseText(root: string): string | null {
  const file = readdirSync(root).find((f) => LICENSE_FILE.test(f));
  return file ? readFileSync(join(root, file), 'utf8').trim() : null;
}

/** Лицензия (или выражение «A OR B», «A AND B») из белого списка. */
export function isAllowed(expr: string, allowed: readonly string[] = allowlist): boolean {
  return expr
    .replace(/[()]/g, '')
    .split(/\s+OR\s+/)
    .some((alt) => alt.split(/\s+AND\s+/).every((id) => allowed.includes(id.trim())));
}

function section(title: string, body: string): string {
  return `\n\n${'='.repeat(72)}\n${title}\n${'='.repeat(72)}\n\n${body}\n`;
}

/** Текст LICENSES.txt: шапка из credits.ts, фигуры Cburnett, тексты лицензий пакетов. */
export function noticesText(packages: readonly (ShippedPackage & { readonly text: string })[], piecesLicense: string): string {
  const pieces = piecesLicense.replace(/^# /, '').replace(/\*\*|`/g, '').trim();
  let out = noticesHeader() + section('Шахматные фигуры Cburnett', pieces);
  for (const p of packages) out += section(`${p.name}@${p.version} — ${p.license}`, p.text);
  return out;
}

export function shippedLicenses(root: string = process.cwd()): Plugin {
  return {
    name: 'shipped-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const ids: string[] = SERVICE_WORKER_PACKAGES.map((name) => join(root, 'node_modules', name, 'index.js'));
      for (const file of Object.values(bundle)) {
        if (file.type === 'chunk') ids.push(...Object.keys(file.modules));
        // Шрифты и прочие файлы из пакетов (Nunito) — по исходным путям ассетов
        else ids.push(...(file.originalFileNames ?? []).map((name) => join(root, name)));
      }
      const list = shippedPackages(ids);
      const withText = list.map((p) => {
        const text = licenseText(p.dir);
        if (!text) this.error(`Нет файла лицензии у пакета ${p.name}@${p.version} (${p.dir})`);
        if (!isAllowed(p.license)) this.error(`Лицензия ${p.license} пакета ${p.name} не из белого списка`);
        return { ...p, text };
      });
      const pieces = readFileSync(join(root, 'src/chess/pieces/LICENSE.md'), 'utf8');
      const shipped: ShippedPackage[] = list.map(({ name, version, license }) => ({ name, version, license }));
      this.emitFile({ type: 'asset', fileName: 'licenses.json', source: JSON.stringify(shipped, null, 1) });
      this.emitFile({ type: 'asset', fileName: 'LICENSES.txt', source: noticesText(withText, pieces) });
    },
  };
}
