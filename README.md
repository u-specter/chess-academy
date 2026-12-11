# Академия шахмат и шашек

Личное мобильное приложение (PWA) для обучения шахматам, русским шашкам (8×8) и международным шашкам (10×10).

- Дизайн: `design/DESIGN.md` и макеты `design/screens/*.dc.html`.
- Исследования, программа курса, стек и план: `research/` (начинать с `research/README.md` и `research/PLAN.md`).

## Стек

Vite + Vue 3 + TypeScript, PWA (`vite-plugin-pwa`, Workbox). Хостинг — GitHub Pages, выкладка через GitHub Actions при пуше в `main`.

## Команды

```bash
npm ci
npm run dev        # разработка
npm run check      # типы + юнит-тесты + белый список лицензий
npm run e2e        # браузерные тесты на сборке, экран 390×844
FUZZ_FULL=1 npx vitest run tests/oracle   # полная сверка ядра шашек с оракулами (12 000 позиций на вариант)
npm run build      # сборка в dist/
node scripts/render-icons.mjs   # перерисовать PNG-значки из public/icons/icon.svg
```

## Шашки

Ядро правил — своё (`src/draughts/`, контракт в `CONTRACT.md`): русские 8×8 (Минспорт 2022) и международные 10×10 (FMJD).
В тестах оно сверяется с тремя независимыми библиотеками под MIT (narabe, draughts.js, damka — только devDependencies и `tests/oracle/vendor`).

## Правила

- Цвета, скругления и грани — только в `src/styles/tokens.css`.
- В клиент не попадают пакеты под GPL/AGPL (`npm run licenses`).
- Ключи API в репозиторий и в клиент не кладутся.
