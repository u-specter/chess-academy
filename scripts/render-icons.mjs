// Рендер PNG-значков из public/icons/icon.svg. Запуск: node scripts/render-icons.mjs
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = await readFile(dir + 'icon.svg', 'utf8');

// maskable: значок в безопасной зоне (80%), фон тот же
const maskable = svg.replace('<g fill', '<g transform="translate(51.2 51.2) scale(0.8)" fill');

const jobs = [
  { file: 'icon-192.png', size: 192, src: svg },
  { file: 'icon-512.png', size: 512, src: svg },
  { file: 'icon-maskable-512.png', size: 512, src: maskable },
  { file: 'apple-touch-icon.png', size: 180, src: svg },
];

const browser = await chromium.launch();
try {
  for (const { file, size, src } of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    const sized = src.replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<style>html,body{margin:0}</style>${sized}`);
    await page.screenshot({ path: dir + file, omitBackground: false });
    await page.close();
    console.log('ok', file);
  }
} finally {
  await browser.close();
}
