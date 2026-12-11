# Источники пакетов задач

## chess.json — шахматные задачи Lichess

| | |
|---|---|
| Источник | База задач Lichess: https://database.lichess.org/lichess_db_puzzle.csv.zst |
| Лицензия | CC0 1.0 (общественное достояние), https://database.lichess.org/#puzzles |
| Выгрузка | `Last-Modified: Tue, 01 Dec 2026 20:55:29 GMT`, `content-length: 311006374`, ETag `"6b0f3441-128994a6"` (скачано 11.12.2026) |
| Строк в выгрузке | 6 217 718 (столбцы `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate`) |
| Сборщик | `scripts/build-chess-pack.mjs`, запуск `npm run build:chess-pack -- <путь к .csv.zst>`. Дамп читается потоком через `zstd -dc`, распакованный файл на диск не пишется |
| В пакете | 1537 задач, 41 мотив, 498 КБ, ≈ 106 КБ gzip (`gzip -9`) |

### Поля

`id` = `lichess:<PuzzleId>`; `fen` и `moves` — как в CSV (FEN до хода соперника, `moves[0]` — ход соперника, UCI); `rating` = `Rating`; `themes` — все теги Lichess; `source.url` = `GameUrl`.

### Фильтры (research/PLAN.md §4.1)

По порядку; в скобках — сколько строк осталось после фильтра на этой выгрузке (из 6 217 718).

1. `Popularity ≥ 85` (4 499 082).
2. `NbPlays ≥ 1000` (1 906 490).
3. `RatingDeviation ≤ 90` (1 742 587).
4. `600 ≤ Rating < 2200` (1 644 594).
5. Не больше 4 ходов ученика: `Moves` ≤ 8 полуходов (1 620 027).

Прошли фильтры: 1 620 027. Из них без тактического тега из списка приоритета — 403 380 (не берутся).

### Главный мотив

Первый тег задачи из списка приоритета (`MOTIF_PRIORITY` в сборщике): известные матовые картины (`smotheredMate`, `backRankMate`, `anastasiaMate`, `arabianMate`, `bodenMate`, `epauletteMate`, `hookMate`, `dovetailMate`, `doubleBishopMate`) → `mateIn1` → особые ходы (`enPassant`, `underPromotion`, `castling`) → узкие приёмы (`doubleCheck`, `discoveredCheck`, `discoveredAttack`, `interference`, `clearance`, `xRayAttack`, `skewer`, `deflection`, `attraction`, `capturingDefender`, `intermezzo`) → широкие (`fork`, `pin`, `trappedPiece`, `promotion`, `zugzwang`, `quietMove`, `defensiveMove`, `attackingF2F7`, `hangingPiece`) → `mateIn2`, `mateIn3`, `mateIn4` → `sacrifice`, `advancedPawn`, `exposedKing`, `kingsideAttack`, `queensideAttack`.

Теги `enPassant`, `underPromotion`, `castling`, `quietMove`, `doubleCheck` и `discoveredCheck` засчитываются, только если описывают **первый ход ученика** (`moves[1]`, проверка в chess.js): взятие на проходе; превращение не в ферзя; рокировка; ход без взятия и без шаха; после хода шах дают не меньше двух фигур; после хода шах даёт фигура, которая не ходила (при рокировке ходившими считаются король и ладья). Иначе подсказка первого уровня увела бы ученика от верного хода, и задача получает следующий тег по списку. На этой выгрузке так не засчитано: `discoveredCheck` 17 575, `quietMove` 10 808, `doubleCheck` 4 095, `enPassant` 1 494, `castling` 258, `underPromotion` 202.

Мотивом никогда не бывают мета-теги длины, фазы, оценки и уровня (`short`, `long`, `veryLong`, `oneMove`, `opening`, `middlegame`, `endgame`, `*Endgame`, `advantage`, `crushing`, `equality`, `master`, `masterVsMaster`, `superGM`, `mate`). Не берутся и малоизвестные картины мата (`pillsburysMate`, `operaMate`, `cornerMate`, `triangleMate`, `blindSwineMate`, `morphysMate`, `killBoxMate`, `vukovicMate`, `balestraMate`, `swallowstailMate`) и тег `collinearMove`: такие задачи получают следующий тег по списку. Мотив, которого хватает (≥ 3 задачи) меньше чем на 3 корзины рейтинга, сборщик выбрасывает автоматически; на этой выгрузке выброшенных нет.

### Отбор

- Клетка = мотив × корзина рейтинга по 200 (600–799, …, 2000–2199).
- Квота корзины пропорциональна весам `1.0, 1.3, 1.5, 1.5, 1.2, 0.9, 0.7, 0.5` от 1500. Низкие рейтинги гуще: новичок начинает около 1200 (1500 − 300).
- Внутри корзины каждая клетка, где есть хотя бы 3 кандидата, получает минимум 3 задачи. Остаток делится по весам: основные мотивы (`mateIn1`, `backRankMate`, `fork`, `pin`, `skewer`, `discoveredAttack`, `hangingPiece`, `mateIn2`) получают вес 3, остальные — 1.
- Внутри клетки кандидаты упорядочены по SHA-1 от `PuzzleId` (при равенстве — по id). Каждого кандидата сборщик проверяет в chess.js: все ходы легальны; при матовом теге (`mate`, `mateInN`, `*Mate`) финальная позиция — мат. Если кандидат не прошёл проверку, берётся следующий. Клетка, в которой после проверки осталось меньше 3 задач, выбрасывается. На этой выгрузке отбракованных задач 0, выброшенных клеток 0.
- Отбор детерминирован: та же выгрузка даёт байт-в-байт тот же файл. Файл отсортирован по рейтингу, затем по id.

### Распределение (задач в корзине)

| 600 | 800 | 1000 | 1200 | 1400 | 1600 | 1800 | 2000 |
|---|---|---|---|---|---|---|---|
| 174 | 227 | 262 | 262 | 209 | 157 | 123 | 123 |
