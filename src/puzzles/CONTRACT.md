# Контракт вехи M3: задачи, реванш, рейтинг

Типы уже записаны и **не меняются без согласования**:
- `src/puzzles/types.ts` — `ChessPuzzle`, `DraughtsPuzzle`, `Puzzle`, `Motif`, `GameId`.
- `src/progress/types.ts` — `Outcome`, `Attempt`, `ReviewCard`, `StoredFsrsCard`, `Rating`, `ProgressFile`, `DayKey`.

Зависимости уже установлены, **ничего не устанавливать**: `ts-fsrs@5.4.2` (закреплена, см. research/09 §1), `idb@8.0.4`, dev: `fake-indexeddb`, `tsx`. `package.json` не трогать (скрипты `build:chess-pack`, `build:draughts-pack` уже есть).

Общие правила: TypeScript strict + `noUncheckedIndexedAccess`; данные неизменяемы (новые объекты, без мутаций входа); функции < 50 строк; комментарии и сообщения — по-русски; никаких `console.log` в `src/`. Тесты — Vitest в `tests/unit/**`.

## Модули и владельцы

| Модуль | Кто пишет | Файлы |
|---|---|---|
| A. Пакет шахматных задач Lichess | агент A | `scripts/build-chess-pack.mjs`, `src/puzzles/data/chess.json`, `src/puzzles/motifs-chess.ts`, `src/puzzles/data/SOURCES.md`, `tests/unit/puzzles/chess-pack.test.ts` |
| B. Прогресс: FSRS, реванш, Glicko-2, подбор, хранилище | агент B | `src/progress/*.ts` (кроме `types.ts`), `tests/unit/progress/*.test.ts` |
| C. Пакеты шашечных задач | агент C | `scripts/build-draughts-pack.ts`, `src/puzzles/data/russian.json`, `src/puzzles/data/international.json`, `src/puzzles/motifs-draughts.ts`, `tests/unit/puzzles/draughts-pack.test.ts` |
| D. Ход решения, экран «Задачи», служебная страница | основной | `src/puzzles/runner.ts`, `src/puzzles/motifs.ts`, `src/puzzles/packs.ts`, `src/views/puzzles/*`, e2e |

## A. Пакет Lichess

- `export const CHESS_MOTIFS: Readonly<Record<string, Motif>>` в `motifs-chess.ts`. Ключ — тег Lichess (`fork`, `pin`, `mateIn1`, `backRankMate`…).
- `chess.json` — массив `ChessPuzzle`, около 1500 задач, рейтинг 600–2200. Каждый `motif` есть в `CHESS_MOTIFS`.
- Источник — `https://database.lichess.org/lichess_db_puzzle.csv.zst` (CC0). Скачивать в scratchpad и читать потоком через `zstd -dc`; распакованный файл в репозиторий не класть. Дату выгрузки (Last-Modified) записать в `SOURCES.md`.
- Фильтры (PLAN §4.1): `Popularity ≥ 85`, `NbPlays ≥ 1000`, `RatingDeviation ≤ 90`, не больше 4 ходов ученика.
- Мотив — первый тег из списка приоритета тактических тегов (маты и мотивы: `mateIn1`, `backRankMate`, `smotheredMate`, `fork`, `pin`, `skewer`, `discoveredAttack`, `doubleCheck`, `hangingPiece`, `trappedPiece`, `deflection`, `attraction`, `interference`, `clearance`, `xRayAttack`, `capturingDefender`, `intermezzo`, `promotion`, `quietMove`, `zugzwang`, `sacrifice`, `mateIn2`, `mateIn3`…). Мета-теги длины, фазы и оценки (`short`, `long`, `oneMove`, `middlegame`, `endgame`, `opening`, `advantage`, `crushing`, `equality`, `master`…) мотивом не бывают.
- Выборка стратифицирована: мотив × корзина рейтинга по 200. В каждой непустой клетке — не меньше 3 задач, чтобы у реванша были «сёстры» в пределах ±200.
- Тест проигрывает каждую линию в chess.js: все ходы легальны; если в `themes` есть мат — последняя позиция мат.

## C. Шашки

- `export const DRAUGHTS_MOTIFS: Readonly<Record<string, Motif>>` в `motifs-draughts.ts`.
- `russian.json`, `international.json` — массивы `DraughtsPuzzle`. Первыми идут две задачи из макета `design/screens/Puzzle.dc.html` (id `design:russian:1`, `design:international:1`).
- `id` стабильны между пересборками: прогресс ссылается на них.
- **Однозначность** (иначе ученика отправят в реванш за верный ход): на каждом ходе ученика ход из `solution` — либо единственный легальный, либо единственный, достигающий цели задачи (цель проверяется перебором). Каждый ответ соперника в `solution` — единственный легальный ход. Генератор проверяет это перебором, тест проверяет снова.

## B. Прогресс — публичный API

`src/progress/clock.ts`
- `now(): Date` — часы устройства + служебный сдвиг в днях (localStorage `academy.clockOffsetDays`; если localStorage нет — 0).
- `getClockOffset(): number`, `setClockOffset(days: number): void`.
- `dayKey(d: Date): DayKey` — локальная дата `YYYY-MM-DD`.
- `addDays(day: DayKey, n: number): DayKey`.

`src/progress/glicko2.ts`
- `DEFAULT_RATING: Rating` = 1500 / 350 / 0.06.
- `updateRating(player: Rating, games: readonly { rating: number; rd: number; score: 0 | 0.5 | 1 }[]): Rating` — алгоритм Glickman (τ = 0.5). Тест: пример из «Example of the Glicko-2 system» (1500/200/0.06 против 1400/30 W, 1550/100 L, 1700/300 L → ≈1464.06 / 151.52 / 0.05999).
- Рейтинг задачи без RD (шашки) — передавать rd = 100.

`src/progress/fsrs.ts`
- `newFsrsCard(now: Date): StoredFsrsCard`.
- `reviewFsrs(card: StoredFsrsCard, outcome: Outcome, now: Date): StoredFsrsCard` — `fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: false }))`; clean → Good, hinted → Hard, failed → Again.
- **Инвариант (тест на поведение, не на имя ключа):** после любого `reviewFsrs` срок не раньше начала следующего локального дня. Again на новой карточке → не раньше завтра.

`src/progress/revanche.ts` (чистые функции)
- `openCard(puzzle: Puzzle, now: Date): ReviewCard` — ошибка вне реванша; FSRS получает Again.
- `recordRevanche(card: ReviewCard, puzzleId: string, outcome: Outcome, now: Date): ReviewCard`:
  - failed → Again, `successDays` = [];
  - clean/hinted → FSRS-оценка; день добавляется в `successDays`, если он отличается от последнего; `status = 'cleared'`, когда в `successDays` два разных дня.
  - `history` дополняется всегда.
- `isDue(card, now): boolean` — `active` и `dayKey(fsrs.due) ≤ dayKey(now)`. **Сравнение по дням, не по времени:** ошибка в 21:00 возвращается утром следующего дня. Тест: ошибка в 23:00 → в 00:05 следующего дня карточка уже просрочена, в 23:59 того же дня — ещё нет.
- `dueCards(cards, now, limit = 10): ReviewCard[]` — просроченные, самые старые сроки первыми.
- `pickRevanchePuzzle(card, pool: readonly Puzzle[], seen: ReadonlySet<string>): Puzzle | null` — пока в `history` нет записей реванша — исходная задача; дальше — «сестра»: тот же `game` и `motif`, |rating − ratingAnchor| ≤ 200, не из `seen`, ближайшая по рейтингу; если нет — исходная.

`src/progress/selection.ts`
- `pickNew(pool: readonly Puzzle[], rating: number, seen: ReadonlySet<string>, count: number, offset = -300): Puzzle[]` — ближайшие к `rating + offset`, без повторов из `seen`, без двух одинаковых мотивов подряд, детерминированно.

`src/progress/streak.ts`
- `streakDays(days: readonly DayKey[], today: DayKey): number` — дни подряд, заканчивая сегодня или вчера. Дни — `activeDays(attempts, lessons)` из `src/progress/activity.ts`: попытка задачи или экзамена либо пройденный урок.

`src/progress/points.ts`
- `POINTS = { clean: 10, revancheCleared: 10, revancheOnTime: 2, lesson: 20, exam: 50 } as const`. `lesson` — за первое прохождение урока (M5), начисляется вместе с отметкой урока в `completeLesson` одной транзакцией. `exam` — за первый сданный экзамен этапа (M6), начисляется в `recordExam` одной транзакцией; отдельные задачи экзамена очков не дают.

`src/progress/store.ts` (IndexedDB через `idb`, база `academy`, версия 1)
- `openProgressStore(dbName = 'academy'): Promise<ProgressStore>`.
- Экзамены (M6): `AttemptContext` дополнен `'exam'` (как `daily`: первая попытка меняет рейтинг, провал открывает реванш, очков нет); `recordExam(id, record, points)` и `exams()` — записи `ExamRecord` в meta с ключом `exam:<id>`, в файле экспорта — необязательное поле `exams`.
- Знакомство (M6): `profile()` и `saveProfile(p)` — `Profile { games, levels, weekGoal, at }` в meta с ключом `profile`, в файле экспорта — необязательное поле `profile`. Импорт файла без него прежний выбор сохраняет. Отметка «знакомство пройдено или пропущено» — `academy.onboarded` в localStorage (`src/lib/onboarding.ts`).
- `ProgressStore`: `commit(change: { attempt: Attempt; card?: ReviewCard; rating?: { game: GameId; value: Rating }; points?: number }): Promise<void>` — всё в **одной** транзакции; `addAttempt(a)`, `attempts(game?)`, `cards(game?)`, `putCard(c)`, `rating(game)` (нет записи → `DEFAULT_RATING`), `putRating(game, r)`, `points()`, `addPoints(n)`, `exportFile(): Promise<ProgressFile>`, `importFile(data: unknown): Promise<void>` (проверяет формат и типы полей, при ошибке бросает `Error` с русским текстом и ничего не меняет; при успехе **заменяет** весь прогресс), `clear()`, `close()`.

`src/progress/service.ts` — то, что зовёт экран
- `interface QueueItem { puzzle: Puzzle; context: AttemptContext; cardId?: string }`.
- `buildQueue(store, pool: readonly Puzzle[], game: GameId, now: Date, size = 10): Promise<QueueItem[]>` — сначала просроченные реванши этой игры (не больше 10), затем новые задачи `pickNew` около `рейтинг − 300`; `seen` — все задачи из попыток.
- `recordResult(store, input: { item: QueueItem; outcome: Outcome; hintLevel: HintLevel; durationMs: number }, now: Date): Promise<{ points: number; cleared: boolean; rated: boolean }>`:
  - всё пишет одним `store.commit(...)`;
  - пишет `Attempt`;
  - `daily`: если задачу раньше не решали — обновляет рейтинг (задача: rating, rd 100 для шашек, 80 для шахмат; score 1 при clean/hinted, 0 при failed); failed → `openCard` (если карточки на эту задачу ещё нет);
  - `revanche`: `recordRevanche`, рейтинг не трогает;
  - очки: clean в daily → +10; успех в реванше → +2; карточка стала `cleared` → ещё +10.

## D. Ход решения (основной)

`src/puzzles/runner.ts` — чистые функции поверх `ChessPosition` и ядра шашек: старт задачи (для шахмат — применить `moves[0]`), проверка хода ученика (в шахматах на последнем ходе засчитывается любой мат), ответ соперника, подсказка 2 уровня (поле фигуры), текст решения.
