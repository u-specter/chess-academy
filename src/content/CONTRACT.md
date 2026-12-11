# Контракт вехи M4: конвейер контента и проверка позиций

Типы записаны в `src/content/types.ts` и **не меняются без согласования**. Схема — research/PLAN.md §3, валидатор V1–V5 — §4.3.

Установлено, **ничего не устанавливать**: Stockfish 19 (`/opt/homebrew/bin/stockfish`, GPL — только инструмент на машине владельца, в приложение не попадает), chess.js, ядро шашек `src/draughts`, tsx. `package.json` не трогать: скрипты `validate:content`, `verify:chess-pack` уже есть.

Общие правила: TypeScript strict + `noUncheckedIndexedAccess`; без мутаций входа; функции < 50 строк; тексты и причины — по-русски; без `console.log` в `src/` (в `scripts/` можно). Тесты — Vitest в `tests/unit/**`. Тесты, которым нужен Stockfish, пропускаются, если его нет: `describe.skipIf(!hasStockfish())`.

## Данные (`src/content/data/`)

| Файл | Что |
|---|---|
| `sources.json` | `Source[]` |
| `topics.json` | `Topic[]` — каталог первого среза |
| `lessons/<id>.json` | один `Lesson` на файл |
| `provenance/<id>.json` | один `Provenance` на файл, `id = prov.<lessonId>` |
| `report.json` | `ContentReport` — пишет только валидатор |
| `pack-report.json` | `PackReport` — пишет только проверка пакета Lichess |

Позиции — **только из данных**: задачи и партии Lichess (CC0), макеты `design/screens/*`, позиции, построенные ядром правил. Позиции «из памяти» запрещены. Тексты — своими словами.

## Модули и владельцы

| Модуль | Кто | Файлы |
|---|---|---|
| P. Конвейер: V1, V2, V5, хеши, отчёт, скрипт, свежесть отчёта в CI | агент P | `src/content/validate/{schema,legal,license,hash,report}.ts`, `scripts/validate-content.ts`, `tests/unit/content/pipeline.test.ts`, `tests/unit/content/freshness.test.ts` |
| E. Движки и V3/V4 | агент E | `src/content/validate/{stockfish,draughts-search,solve}.ts`, `tests/unit/content/solve.test.ts` |
| C. Первый срез контента | агент C | `src/content/data/{sources,topics}.json`, `lessons/*`, `provenance/*` |
| K. Проверка пакета Lichess движком | агент A (пакет) | `scripts/verify-chess-pack.mjs`, `src/content/data/pack-report.json`. **Сначала только отчёт** (кандидаты и причины), пакет не пересобирается, пока основной не посмотрит цифры: на опубликованные id уже ссылается прогресс |
| R. Страница «Отчёт проверки», CI, e2e | основной | `src/views/report/*`, роутер, workflow, e2e |

## Интерфейс между P и E

`src/content/validate/solve.ts` (пишет E):

```ts
export interface Engines {
  readonly stockfish: StockfishEngine | null; // null — нет движка: шахматные V3/V4 → 'unverifiable'
}
export async function checkSolution(step: LessonStep, game: GameId, engines: Engines): Promise<CheckResult>; // V3
export async function checkClaims(step: LessonStep, game: GameId, engines: Engines): Promise<CheckResult>;   // V4
```

`src/content/validate/stockfish.ts` (пишет E): `openStockfish(path?: string): Promise<StockfishEngine>`; `StockfishEngine.analyse(fen, { multipv, depth })` → строки `{ move (UCI), scoreCp | mate, pv[] }`; `close()`. Путь — `process.env.STOCKFISH ?? 'stockfish'`. `hasStockfish(): boolean`.
**Детерминизм:** `Threads=1`, фиксированный `Hash` (например 64), `ucinewgame` перед каждой позицией, только фиксированная глубина (не время и не узлы). Параметры записываются в `by` (`'stockfish 19, depth 20, threads 1'`), иначе вердикты в `report.json` будут прыгать между прогонами.

Модули `src/content/validate/*` — только для Node (скрипты и тесты). Приложение их не импортирует: страница отчёта берёт только типы и JSON.

V1/V2/V5 (пишет P) — синхронные функции `(lesson, ctx) => CheckResult` по шагам; V5 — по уроку (`Lesson`, `Source[]`, `Provenance`).

## Правила проверки

- **V1 схема:** все поля и типы; id уникальны; `topic` существует; `requires` ссылаются на существующие темы; шаги пронумерованы 1…N; в `lessons/<id>.json` id совпадает с именем файла.
- **V2 легальность:** позиция законна (chess.js `validateFen`; ядро шашек `parseFen`), очередь хода есть; каждый ход в `expected` и `mistakes` легален в своей позиции; поля в `marks` существуют на доске.
- **V3 решение:** шахматы — каждый ход ученика в линии лучший по Stockfish (мат: при `acceptAnyMate` годится любой мат), ответы соперника — лучшая защита (в пределах 30 сп или тот же мат). Шашки — перебор ядра: ход ученика — лучший по материалу на глубине перебора, ответы соперника — лучшие. Не хватило глубины — `unverifiable`.
- **V4 утверждения:** `mate` — Stockfish видит мат не дальше `moves` и при лучшей защите; `only-move` — второй ход хуже лучшего не меньше чем на 150 сп (или не ведёт к мату, если лучший матует); `material` — **изменение** баланса материала от начальной позиции шага: сыграть ход(ы) ученика из линии, затем Stockfish играет за обе стороны по одному полуходу на фиксированной глубине 16–20 полуходов; защита начинается с **первого ответа соперника** (а не с ответа, показанного в уроке: «во всех ответах», PLAN §4.3). Подсчёт «сразу после Кxa8» неверен: конь теряется позже, когда подходит король. Шашки — то же своим перебором (простая 1, дамка 3). **Приёмочный тест** (E кладёт позицию прямо в свой тест, из `Lesson.dc.html:138-146`, а не читает файл C): урок «Вилка конём» из макета (`Lesson.dc.html:138-146`) с утверждением `material w ≥ 5` **не проходит**: при лучшей защите чёрные отыгрывают коня, итог — ладья за коня (+2). С утверждением `≥ 2` проходит. `Лd8#` из `Puzzle.dc.html` проходит как `mate 1` + `only-move`.
- **V5 лицензия и происхождение:** у каждого `sourceId` есть карточка; красных источников нет; у жёлтых нет позиций (только идеи); журнал происхождения есть и покрывает каждый шаг; цитаты ≤ 2 фраз и с локатором.
- **Статус шага:** `failed`, если хоть одна проверка `fail`; иначе `unverifiable`, если есть `unverifiable`; иначе `passed`.
- **Свежесть (CI, без Stockfish):** каждый шаг каждого урока есть в `report.json` с тем же `hash`; у `approved` урока нет `failed` шагов. Хеш — sha256 канонического JSON **только проверяемых машиной полей** шага: `position`, `expected`, ходы `mistakes` (`move`, `reply`), `claims`, `marks` (ключи по алфавиту). Правка текста не требует перепроверки движком.

## Команды

- `npm run validate:content` → `tsx scripts/validate-content.ts` (флаг `--only <lessonId>`), пишет `report.json`, печатает сводку, код выхода 1, если `approved` урок не прошёл.
- `npm run verify:chess-pack` → `node scripts/verify-chess-pack.mjs <dump.csv.zst>`.
