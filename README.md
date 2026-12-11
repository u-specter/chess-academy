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
npm run build      # сборка в dist/
node scripts/render-icons.mjs   # перерисовать PNG-значки из public/icons/icon.svg
```

## Правила

- Цвета, скругления и грани — только в `src/styles/tokens.css`.
- В клиент не попадают пакеты под GPL/AGPL (`npm run licenses`).
- Ключи API в репозиторий и в клиент не кладутся.
