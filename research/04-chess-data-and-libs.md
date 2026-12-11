# 04. Шахматы: открытые данные и JS-библиотеки для мобильного веб-приложения

Дата исследования: 2026-12-11. Направление: chess-data-libs. Код приложения не писался. Все проверки выполнены в черновой папке `/private/tmp/claude-501/s/245114218064/scratchpad/chess-research/`.

Метки источников:
- [прочитано: URL] — страница или файл открыты в этой сессии, нужный текст виден;
- [известно, не открывал] — не открывал (или открыть не удалось), опираюсь на общие знания или сниппет поиска.

Позиции и ходы в отчёте взяты только из скачанных машиночитаемых данных, у каждого указан URL.

---

## 0. Главное

1. **Задачи.** Берём базу задач Lichess: 6 217 718 задач с рейтингом и темами, лицензия **CC0**, обновление 2026-12-02. Её можно урезать по теме, рейтингу, популярности и числу решений до нескольких тысяч задач. 6000 задач занимают около **290 КБ в gzip**. Все 159 217 строк проверенного куска базы воспроизводятся в chess.js без единой ошибки.
2. **Дебюты.** Набор `lichess-org/chess-openings`: **CC0**, поля ECO / name / PGN (в `dist/` ещё UCI и EPD), около 3,9 тыс. строк. Названия только на английском. Русских названий в Wikidata (CC0) всего 147, перевод придётся делать самим.
3. **Правила шахмат: chess.js 1.4.0.** Лицензия BSD-2-Clause, TypeScript, без зависимостей, около 12,6 КБ в min+gzip. Санити-проверка пройдена: FEN, легальные ходы, ход, мат.
4. **Доска: своя.** DESIGN.md требует одну доску для шахмат 8×8, шашек 8×8 и шашек 10×10, со своими подсветками и темами. В chessground (GPL-3) и cm-chessboard (MIT) размер 8×8 зашит в код. react-chessboard (MIT) поддерживает произвольное число рядов и колонок и свой рендер клеток и фигур, но требует React 19. Стек ещё не выбран, поэтому это вариант, а не решение.
5. **Движок: Stockfish 19 lite single-threaded** из `nmrugg/stockfish.js`, GPL-3.0. Это 1,85 МБ wasm (1,20 МБ gzip) плюс 28 КБ js. Работает без заголовков COOP/COEP, то есть на любом статическом хостинге, включая GitHub Pages. Многопоточные сборки требуют cross-origin isolation. На GitHub Pages её можно получить только обходом через service worker (`coi-serviceworker`). Для задач движок не нужен: решения уже лежат в данных.
6. **Эндшпиль: API `tablebase.lichess.org`.** Без авторизации, `Access-Control-Allow-Origin: *`, кэш 14 дней. Проверено живым запросом. Локальные таблицы Syzygy не вариант: даже 3–5 фигур занимают 939 MiB.
7. **Фигуры.** Внимание: в пакет cm-chessboard входит набор staunty под лицензией **CC BY-NC-SA 4.0**. README называет его набором по умолчанию, но в коде 8.15.8 по умолчанию стоит `pieces/standard.svg`, это набор Cburnett с Wikimedia (CC BY-SA 3.0 по заголовку спрайта); staunty подключается, только если указать его явно (исправлено при проверке). Набор alpha вообще несвободный. Безопасные варианты: cburnett с Wikimedia Commons (мультилицензия, есть BSD-вариант), chessnut (Apache-2.0), fantasy/spatial/celtic (MIT), rhosgfx (CC0). Или нарисовать свой набор в стиле дизайна.
8. **Студии Lichess**: открытая лицензия не найдена и не подтверждена. Страницу правил открыть не удалось (403). По сниппету поиска, права у авторов, Lichess получает лицензию для себя. Агент «Библиотеки» может давать ссылку на студию, но не копировать её в курс.

---

## 1. Как проверял

- Страницы и README скачивал через `curl` и GitHub raw / GitHub API. Метаданные npm — через `npm view`. Live-API Lichess проверял запросами.
- Скачал первые 8 000 001 байт файла `lichess_db_puzzle.csv.zst` (Range-запрос) и распаковал в 159 217 строк, это около 2,56% базы. На них считал распределения и прогнал все решения через chess.js.
- Собрал бандлы через `esbuild 0.28.2` (`--bundle --minify --format=esm`) и измерил `gzip -9`.
- Скачал Stockfish 19 lite-single (wasm + js) и измерил размеры. **Запустить движок не удалось**: среда заблокировала исполнение скачанного файла. Производительность на телефоне **не измерялась**.
- Страница `lichess.org/terms-of-service` отдаёт Cloudflare 403. Копию из веб-архива получить не дали, обходить блокировку не стал.

---

## 2. Данные

### 2.1. База задач Lichess (`lichess_db_puzzle.csv.zst`)

[прочитано: https://database.lichess.org/]

| Параметр | Значение |
|---|---|
| Объём | **6 217 718** задач, «rated, and tagged» |
| Обновление | «This file was last updated on 2026-12-02» |
| Размер файла | 311 006 374 байт (около 311 МБ, zstd), `last-modified: Tue, 01 Dec 2026` (по заголовкам HTTP) |
| Лицензия | «Database exports are released under the Creative Commons CC0 license. Use them for research, commercial purpose, publication, anything you like.» |
| Формат | CSV: `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate` |

Как устроена задача (цитаты со страницы):
- «Moves are in UCI format. Use a chess library to convert them to SAN, for display.»
- «FEN is the position before the opponent makes their move. The position to present to the player is after applying the first move to that FEN. The second move is the beginning of the solution.»
- «All player moves of the solution are "only moves"… An exception is made for mates in one: there can be several. Any move that checkmates should win the puzzle.» Для приложения это значит, что в `mateIn1` засчитывать надо любой матующий ход, а не только записанный.
- `Popularity` лежит в диапазоне от −100 до 100. Это голоса игроков, взвешенные.
- `OpeningTags` заполнено только у задач, которые начинаются до 20-го хода.
- `DailyDate` — Unix-время в миллисекундах, если задача была «задачей дня».
- Как делали базу: «We went through 600,000,000 analysed games… re-analyzed interesting positions with Stockfish NNUE at 40 meganodes». Рейтинг считается по Glicko-2.

В API Lichess это тоже сказано прямо: «Our collection of puzzles is in the public domain» [прочитано: https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml].

**Темы.** Список ключей тем с английскими описаниями лежит в `translation/source/puzzleTheme.xml` [прочитано: https://github.com/lichess-org/lila/blob/master/translation/source/puzzleTheme.xml]. Файл тоже **CC0**, он прямо указан в исключениях `COPYING.md` [прочитано: https://github.com/lichess-org/lila/blob/master/COPYING.md].

Ключи тем из файла: advancedPawn, advantage, anastasiaMate, arabianMate, attackingF2F7, attraction, backRankMate, balestraMate, blindSwineMate, bishopEndgame, bodenMate, castling, capturingDefender, collinearMove, cornerMate, crushing, discoveredCheck, doubleBishopMate, dovetailMate, equality, kingsideAttack, clearance, defensiveMove, deflection, discoveredAttack, doubleCheck, endgame, enPassant, epauletteMate, exposedKing, fork, hangingPiece, hookMate, interference, intermezzo, killBoxMate, pillsburysMate, morphysMate, swallowstailMate, triangleMate, vukovicMate, knightEndgame, long, master, masterVsMaster, mate, mateIn1…mateIn5, middlegame, oneMove, opening, operaMate, pawnEndgame, pin, promotion, queenEndgame, queenRookEndgame, queensideAttack, quietMove, rookEndgame, sacrifice, short, skewer, smotheredMate, superGM, trappedPiece, underPromotion, veryLong, xRayAttack, zugzwang. В файле есть и служебные строки: `mix`, `playerGames` и подобные.

Набор `Lichess/puzzle-themes` на Hugging Face содержит 64 темы с описаниями, CC0 [прочитано: https://huggingface.co/datasets/Lichess/puzzle-themes].

**Русские названия тем.** Файл `translation/dest/puzzleTheme/ru-RU.xml` существует и переведён: например, «Завлечение», «Мат Анастасии» [прочитано: https://github.com/lichess-org/lila/blob/master/translation/dest/puzzleTheme/ru-RU.xml]. Но в `COPYING.md` исключением под CC0 назван только *source*-файл. Переводы под это исключение не попадают и, значит, формально относятся к lila (AGPL-3.0+). Вывод: русские названия и описания тем лучше написать самим.

**Измерения на куске базы** (159 217 строк — первые строки файла, отсортированного по `PuzzleId`):

- Средняя длина строки CSV около 190 байт.
- Частые темы (выборочно из топ-25; пропущены, например, veryLong 12 960, advancedPawn 9 749, defensiveMove 9 668): endgame 79 898, short 79 879, middlegame 71 648, crushing 61 237, mate 50 715, advantage 45 553, long 41 464, oneMove 23 537, mateIn1 23 476, master 21 747, mateIn2 21 195, fork 20 323, kingsideAttack 13 773, sacrifice 12 112, pin 9 450, rookEndgame 8 650, discoveredAttack 8 088, opening 7 671, deflection 6 910, pawnEndgame 5 775.
- Рейтинги по корзинам шириной 400: 0–399: 136; 400–799: 15 907; 800–1199: 43 421; 1200–1599: 37 698; 1600–1999: 31 908; 2000–2399: 20 946; 2400–2799: 8 659; 2800+: 542.
- Фильтр «качественной» задачи: `Popularity ≥ 80`, `NbPlays ≥ 500`, `RatingDeviation ≤ 90`. Его проходят 62 288 из 159 217 строк. Сколько из них в диапазоне рейтинга 600–1399:

| Тема | В куске | Оценка на всю базу (×≈39, **это экстраполяция**) |
|---|---|---|
| fork | 4 033 | ≈157 тыс. |
| pin | 1 563 | ≈61 тыс. |
| mateIn1 | 3 680 | ≈144 тыс. |
| mateIn2 | 4 731 | ≈185 тыс. |
| backRankMate | 656 | ≈26 тыс. |
| skewer | 683 | ≈27 тыс. |
| discoveredAttack | 1 687 | ≈66 тыс. |
| endgame | 12 270 | ≈480 тыс. |
| rookEndgame | 1 220 | ≈48 тыс. |
| pawnEndgame | 546 | ≈21 тыс. |

Вывод: задач хватает с огромным запасом даже на узкие темы для новичка.

**Как урезать базу для офлайн-приложения.** Это делается один раз скриптом при сборке, не в браузере:

1. Потоково читаем полную базу: `zstdcat lichess_db_puzzle.csv.zst | node build-puzzles.mjs`.
2. Фильтруем по теме из нашей программы, корзине рейтинга, `Popularity`, `NbPlays` и `RatingDeviation`. Отдельно стоит исключить `veryLong` для новичков.
3. Каждую выбранную задачу проверяем в chess.js. Предварительно применяем первый ход и сохраняем уже готовую позицию для игрока, чтобы приложению не нужно было делать это при показе.
4. Пишем компактный JSON `[id, fen, moves, rating, themes]` по файлу на тему или этап и кладём в кэш PWA.
   - Измерено: 6000 задач занимают 836 568 байт сырого JSON и **289 979 байт в gzip**.
   - Скорость chess.js: все 159 217 решений (в среднем 4,63 полухода в поле `Moves`, включая первый ход соперника) воспроизводятся примерно за 93 с в Node 22 на этом Mac, около 0,6 мс на задачу. Подборка из тысяч задач проверяется за секунды.
5. Ссылку `https://lichess.org/training/{PuzzleId}` можно хранить как «источник» задачи. Хотя CC0 атрибуции не требует, это честно.

Альтернатива скачиванию полной базы — копия на Hugging Face `Lichess/chess-puzzles` (Parquet, CC0, 6 157 341 задача, «last updated on October 7th, 2026») [прочитано: https://huggingface.co/datasets/Lichess/chess-puzzles]. Простой фильтр по рейтингу через datasets-server API проходит. Мой запрос с функцией над списком тем в `where` вернул ошибку «contains errors or invalid symbols». Для сборки проще скачать CSV или Parquet целиком.

**Пример из данных (для теста приложения).** Задача `00Mbv` из того же скачанного куска (https://database.lichess.org/lichess_db_puzzle.csv.zst):
- FEN `2k2b1r/pp3ppp/1n6/BN2p1P1/2Q1Nn1P/8/PP3P2/2KR4 b - - 0 24`;
- Moves `b6c4 d1d8`, Rating 1463, темы `mate mateIn1 middlegame oneMove operaMate`;
- партия https://lichess.org/game/h1QfViUk/black#48.

### 2.2. Дебюты: `lichess-org/chess-openings`

[прочитано: https://github.com/lichess-org/chess-openings]

- Лицензия: «As a collection of facts, this data set is in the public domain… Insofar as that qualifies for copyright, the work is released under the CC0 Public Domain Dedication». GitHub API тоже отдаёт `CC0-1.0`.
- Формат: файлы `a.tsv`…`e.tsv` по томам ECO, колонки `eco`, `name`, `pgn`. В собранном `dist/` есть ещё `uci` и `epd`. EPD — это FEN без счётчиков ходов, поле en passant заполнено только если взятие на проходе легально.
- Первые строки `a.tsv` [прочитано: https://raw.githubusercontent.com/lichess-org/chess-openings/master/a.tsv]: `A00 Amar Opening 1. Nh3`, `A00 Amar Opening: Paris Gambit 1. Nh3 d5 2. g3 e5 3. f4`.
- Объём: `wc -l` по пяти файлам дал 824 + 782 + 1251 + 645 + 368 строк. Без заголовков это около **3 865 записей**.
- Как классифицировать партию (из README): «play moves backwards until a named position is found».
- Названия устроены как «Семейство: Вариант, Подвариант», на английском. Есть копия в Parquet: `hf.co/datasets/Lichess/chess-openings`. Репозиторий живой: последний push 2026-11-20.

**Русские названия дебютов.** Набор `Lichess/chess-openings-translations` (CC0, выгрузка из Wikidata от 12.05.2026) [прочитано: https://huggingface.co/datasets/Lichess/chess-openings-translations]. Запрос `lang='ru'` через datasets-server вернул **всего 147 строк**, например «Кембридж-Спрингский вариант», «Система Алехина». На 3,9 тыс. записей это капля. Готового полного русского словаря дебютов нет, перевод нужен свой. Его может готовить агент, а проверять пользователь.

### 2.3. Эндшпильные таблицы: Syzygy и API Lichess

**Объём таблиц Syzygy** [прочитано: https://syzygy-tables.info/]:

| Фигур | Таблиц | WDL | DTZ | Всего |
|---|---|---|---|---|
| 3–5 | 145 | 378,1 MiB | 560,9 MiB | **939,0 MiB** |
| 6 | 365 | 67,8 GiB | 81,4 GiB | 149,2 GiB |
| 7 | 1001 | 8,5 TiB | 8,3 TiB | 16,7 TiB |

Зеркала: `tablebase.sesse.net`, `tablebase.lichess.ovh`. В офлайн-PWA такие объёмы не положить. Что означают метрики WDL50 / DTZ50″ и почему DTZ-оптимальная игра не равна кратчайшему мату (DTM), объяснено на странице метрик [прочитано: https://syzygy-tables.info/metrics]. Это важно для эндшпильных уроков: «лучший ход по таблице» не всегда самый короткий путь к мату.

**API.** [прочитано: https://github.com/lichess-org/lila-tablebase] [прочитано: https://github.com/lichess-org/api/blob/master/doc/specs/tags/tablebase/standard.yaml]
- Сервер — `lila-tablebase` (AGPL-3.0+, на основе `shakmaty-syzygy`). Документация называет хост **`tablebase.lichess.org`**, в README сервера фигурирует `tablebase.lichess.ovh`. Оба хоста ответили 200.
- `GET /standard?fen=...` возвращает `category` (win / draw / loss / cursed-win / blessed-loss …), `dtz`, `precise_dtz`, `dtm`, `dtc` и список ходов от лучшего с SAN и UCI. `GET /standard/mainline` возвращает главную линию DTZ. Если позиции нет в таблицах — 404.
- В спецификации `security: []`, то есть авторизация не нужна. Есть параметр `dtc=never|auxiliary|always`.
- Живой запрос с FEN из примера в README (`4k3/6KP/8/8/8/8/7p/8_w_-_-_0_1`) вернул `200`, `access-control-allow-origin: *`, `cache-control: max-age=1209600` (14 дней) и `"category":"win","dtm":17`. Первым ходом пришёл `h8=Q+`.
- Условия: отдельной страницы условий для tablebase не нашёл. Действуют общие правила API Lichess: «Only make one request at a time»; при 429 ждать минуту; заголовок `User-Agent` с названием приложения или контактом обязателен для запросов к lichess.org [прочитано: https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml]. Страница `syzygy-tables.info/legal` пишет: «provided on a best-effort basis, without guarantees of correctness or availability» и логи хранятся не больше 48 часов [прочитано: https://syzygy-tables.info/legal].
- Вывод для приложения:
  - тренажёр эндшпиля «доиграй против идеальной защиты» работает только онлайн, по одному запросу на ход, ответы кэшируются;
  - в офлайне показываем линии, заранее записанные в данные урока (снятые тем же API при сборке).

Проверка лицензий кода: `syzygy1/tb` (генератор) — GPL-2.0; `jdart1/Fathom` (зонд таблиц на C) — MIT; `niklasf/shakmaty-syzygy` — GPL-3.0, архивирован. Всё по метаданным GitHub API, README не читал [прочитано: https://api.github.com/repos/syzygy1/tb], [прочитано: https://api.github.com/repos/jdart1/Fathom], [прочитано: https://api.github.com/repos/niklasf/shakmaty-syzygy].

### 2.4. Другие открытые данные Lichess

[прочитано: https://database.lichess.org/] [прочитано: https://huggingface.co/api/datasets?author=Lichess]

| Набор | Объём | Лицензия | Зачем нам |
|---|---|---|---|
| Оценки позиций `lichess_db_eval.jsonl.zst` | 418 731 891 позиция с оценкой Stockfish, обновление 2026-12-02 | CC0 | Оценки и главные варианты для позиций в уроках без своего движка |
| Партии `standard rated` | 8 410 854 903 партии, по месяцу на файл, около 30 ГБ в месяц | CC0 | Иллюстрации из реальных партий; источник для агента |
| Партии трансляций | 1 335 880 партий | **CC BY-SA 4.0** (не CC0!) | Партии мастеров; нужны атрибуция и share-alike. На HF есть `Lichess/tournament-chess-games` с тегом cc-by-sa-4.0; что это те же трансляции — моё предположение, карточку не открывал |
| `Lichess/chess-puzzles-with-games` (HF) | 1M–10M | CC0 (тег в списке API) | По названию — задачи вместе с исходной партией; карточку не открывал, это предположение |

Обозреватель дебютов `explorer.lichess.org/masters`: в спецификации стоит `security: OAuth2` [прочитано: https://github.com/lichess-org/api/blob/master/doc/specs/tags/openingexplorer/masters.yaml]. Мой запрос без токена тем не менее вернул 200 со статистикой. Полагаться на анонимный доступ нельзя, спецификация требует токен.

### 2.5. Студии, «Практика» и «Обучение» Lichess

- **Правила сайта** [известно, не открывал: https://lichess.org/terms-of-service — страница отдала Cloudflare 403]. Сниппет поиска (не первоисточник) пересказывает так: публикуя контент, пользователь даёт Lichess «a global, non-exclusive, royalty-free license, with the right to sublicense… in accordance with the AGPL license». То есть лицензию получает Lichess, а не третьи лица. Права на студии остаются у авторов. **Открытая лицензия на студии не найдена и не подтверждена.**
- **«Практика».** Структура разделов зашита в код lila, всего `totalChapters = 233` [прочитано: https://github.com/lichess-org/lila/blob/master/modules/practice/src/main/PracticeStructure.scala]. Сами главы — это студии в базе Lichess. Отдельной лицензии на их содержимое я не нашёл.
- **«Обучение» (`ui/learn`).** Уровни лежат прямо в коде, у каждого `goal`, `fen`, `nbMoves` и проверки; этапы pawn, knight, checkmate1, stalemate и другие [прочитано: https://github.com/lichess-org/lila/blob/master/ui/learn/src/stage/list.ts]. Это код lila под AGPL-3.0+. Копировать его в закрытое приложение нельзя. В открытое под AGPL — можно.
- **Вывод для агента «Библиотеки».** Свободно собирать уроки можно из CC0-данных: задачи, дебюты, оценки, партии. Студии и «Практику» агент может предлагать как *ссылку для чтения*. Переносить их ходы и тексты в курс без разрешения автора нельзя.

### 2.6. Прочие открытые наборы задач и эндшпилей

- Сторонние проекты на базе задач Lichess (`brianch/offline-chess-puzzles` и другие) упомянуты на странице базы [прочитано: https://database.lichess.org/]. Их лицензии не проверял.
- yacpdb, PDB «Die Schwalbe» (композиционные задачи): лицензии не подтверждены, в поиске нашлось только упоминание о запрете коммерческого использования PDB [известно, не открывал]. Для обучения новичков композиционные задачи вторичны.
- Старые шахматные книги в общественном достоянии (Project Gutenberg и подобные) могут стать источником для агента [известно, не открывал].
- **Пробел для этапа «Стратегия».** Все темы базы Lichess — тактика, маты, эндшпиль или метка дебюта. Для «Стратегии» готового размеченного набора задач в открытых данных Lichess **нет**. Уроки придётся собирать из других источников.

---

## 3. Библиотеки

### 3.1. Правила

| | chess.js | chessops |
|---|---|---|
| Репозиторий | [прочитано: https://github.com/jhlywa/chess.js] | [прочитано: https://github.com/niklasf/chessops] |
| Лицензия | **BSD-2-Clause** (LICENSE [прочитано: https://raw.githubusercontent.com/jhlywa/chess.js/master/LICENSE], GitHub API, package.json) | **GPL-3.0-or-later** («licensed under the GNU General Public License 3 or any later version») |
| Версия / активность | 1.4.0 (npm, 2025-06-14); 1.0.0 вышла 2025-01-11; push 2026-08-11, 4478 звёзд, 55 открытых issues | 0.15.2 (npm, изменён 2026-11-28); push 2026-12-02 |
| Размер (esbuild min / gzip) | 36 615 / **12 635** байт | 23 818 / **7 627** байт (chess + fen + san + util) |
| Зависимости | нет | `@badrap/result` |
| Возможности | ходы и проверка, FEN, PGN с комментариями (`loadPgn`, `getComments`, `setComment`), `isCheckmate`, `isStalemate`, `isDraw`, `isThreefoldRepetition`, `isDrawByFiftyMoves`, `isInsufficientMaterial`, `undo`, `history`, `attackers`, `isAttacked`, `hash` | битборды, FEN, SAN, UCI, PGN с деревом вариантов и потоковым парсером, Chess960 и варианты, совместимость с chessground |

Методы chess.js взяты из документации [прочитано: https://jhlywa.github.io/chess.js/]. Там же: «By default the constructor will throw an exception if an invalid FEN string is provided».

Вывод: для правил шахмат берём **chess.js**. Лицензия без копилефта, API простой, проверено на данных Lichess. У chessops богаче модель (дерево вариантов PGN, битборды, варианты). Скорость я не сравнивал. Лицензия GPL-3: по моему прочтению, при распространении приложения с chessops всё приложение придётся открыть под GPL. Это моя интерпретация, прямо в README chessops так не написано.

### 3.2. Отрисовка доски

Требование дизайна [прочитано: /Users/umidjon/Desktop/Developer/game/chess/design/DESIGN.md]:
- четыре темы доски;
- подсветка хода внутренней рамкой 5px `#6C3BFF`, «под ударом» — фон `#FFB3B6` и рамка `#C93338`;
- рамка доски скруглена на 8px;
- шашки рисуются кругами;
- та же доска нужна для 8×8 и **10×10**.

| Библиотека | Лицензия | Активность | Размер | Свой рендер | 10×10 | Вердикт |
|---|---|---|---|---|---|---|
| **chessground** (`@lichess-org/chessground` 10.5.0) [прочитано: https://github.com/lichess-org/chessground] | GPL-3.0-or-later. README: «When you use Chessground for your website, your combined work may be distributed only under the GPL. **You must release your source code** to the users of your website.» | push 2026-10-20, 1401 звезда | 33 250 / 12 200 байт (min/gzip) | Стилизация только через CSS, фигуры меняются классом; стрелки и круги в SVG; полная поддержка touch; «No chess logic inside» | **Нет**: в `types.d.ts` жёстко `files: a…h`, `ranks: 1…8` | Хороша для чистых шахмат, если приложение открыто под GPL. Для шашек 10×10 не годится |
| **cm-chessboard** 8.15.8 [прочитано: https://github.com/shaack/cm-chessboard] | MIT (LICENSE в пакете) | push 2026-11-19, 312 звёзд | 34 284 / 8 427 байт | SVG; темы через CSS; спрайт фигур 40×40 с id `wk`, `bp`…; расширения (Markers, Arrows, PromotionDialog, Accessibility) | **Нет**: в `Position.js` и `ChessboardView.js` зашиты `64` и `/ 8` | Только шахматы. В пакете два спрайта: `standard.svg` (Cburnett/Wikimedia, CC BY-SA 3.0 по заголовку) — он и стоит по умолчанию в `src/Chessboard.js`, и **staunty — CC BY-NC-SA 4.0** (заголовок `assets/pieces/staunty.svg`). README в разделе «Piece sets» называет staunty набором по умолчанию, но код это не подтверждает (исправлено при проверке) |
| **react-chessboard** 5.12.4 [прочитано: https://github.com/Clariity/react-chessboard] | MIT | push 2026-11-22, 550 звёзд | не мерил (зависит от `@dnd-kit/core`, `@dnd-kit/modifiers`; peer **React ^19**) | Опции `pieces` (свой рендер-объект), `squareRenderer`, `squareStyles`, `darkSquareStyle` и `lightSquareStyle`, `boardStyle`, `arrows` | **Возможно**: в типах есть `chessboardRows` и `chessboardColumns`. Не рендерил, не проверял | Кандидат, только если выберем React 19 |
| **chessboard.js** (`@chrisoakman/chessboardjs` 1.0.0) [прочитано: https://github.com/oakmac/chessboardjs] | MIT | последний push 2024-04-17; «Project Status (Dec 2022): I am currently focusing my efforts on chessboard2» | — | Нужен **jQuery** | не проверял | Не брать |
| chessboard2 0.5.0 | ISC (GitHub API) | push 2024-02-17 | — | — | — | Не брать, развитие стоит |

**Вывод.** Свой компонент доски — SVG или CSS-grid N×N — проще и честнее подгонки чужой библиотеки:
- одна сетка на 64 и на 100 клеток;
- слои: клетки → подсветки (по DESIGN.md) → фигуры или шашки → стрелки;
- ввод через Pointer Events: «тап-тап» и перетаскивание, зона не меньше 44px.

Объём работы — несколько сотен строк, лицензионных ограничений нет. Логику ввода и анимаций можно подсмотреть в cm-chessboard (MIT). Если команда выберет React 19, react-chessboard можно взять как основу, но 10×10 и шашки с ним нужно проверить прототипом.

### 3.3. Движок

**`nmrugg/stockfish.js`** — npm `stockfish` 19.0.2, опубликован 2026-12-10 [прочитано: https://github.com/nmrugg/stockfish.js].
- Лицензия: «Stockfish.js engine code is GPL v3… The published npm package is licensed under GPL-3.0 because it contains the engine. The non-engine code is MIT licensed.»
- Сборки (из README):

| Сборка | Размер по README | Потоки | Нужна cross-origin isolation |
|---|---|---|---|
| Full | ≈94MB | да | да |
| Full single | ≈94MB | нет | нет |
| Lite | ≈1.6MB | да | да |
| **Lite single** | ≈1.7MB | нет | **нет** |
| ASM-JS | ≈3MB | нет | нет |

- Измерено мной для `v19.0.2/stockfish-19-lite-single.*`: wasm **1 845 971 байт (gzip 1 201 901)**, js 28 360 байт (gzip 11 434).
- Цитаты из README:
  - «most likely, you should use the `lite single-threaded` engine because it is fast and does not require any complicated setup»;
  - «The `lite single-threaded` engine works on any static host with no special configuration»;
  - многопоточным сборкам нужны «both `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`» (для `SharedArrayBuffer`);
  - платформы: «Windows 10+/macOS 11+/iOS 16+/Linux/Android».
- Интерфейс: UCI через `postMessage` в Web Worker; `.wasm` должен лежать рядом с `.js` с MIME `application/wasm`. В WASM-сборках по умолчанию вырезан зонд Syzygy.
- npm-пакет `stockfish` весит **205 МБ** в распакованном виде, потому что содержит все сборки. В PWA копировать только нужные два файла.

**`lichess-org/stockfish-web`** — npm `@lichess-org/stockfish-web` 0.6.1 [прочитано: https://github.com/lichess-org/stockfish-web].
- Лицензия: в npm указана `AGPL-3.0-or-later`, GitHub API показывает `GPL-3.0`. **Расхождение**, разбираться при выборе.
- README сам предупреждает: «optimized for the lichess.org website… It is not straight-forward to load and use. Check out https://github.com/nmrugg/stockfish.js for a simpler browser Stockfish.»
- Есть сборки sf_19, sf_19_smallnet, sf_dev и Fairy-Stockfish 14; в примере сборки — пул pthread.
- Вывод: не брать.

**COOP/COEP на GitHub Pages.** `coi-serviceworker` (MIT, 0.1.7, последний push 2023-12-09) [прочитано: https://github.com/gzuidhof/coi-serviceworker] создан «for situations in which you can't control the headers (e.g. GH pages)».
- При первом заходе перезагружает страницу.
- Должен быть отдельным файлом на своём origin.
- Моё следствие, не проверено: у PWA будет свой service worker, а на одну область действует один SW. Логику добавления заголовков придётся встроить в наш SW.

Поэтому для MVP: **lite single-threaded**, без заголовков. Многопоточность имеет смысл только на хостинге, где можно задать заголовки (Cloudflare Pages, Netlify, Vercel через `_headers` или конфиг [известно, не открывал]), или в нативной обёртке.

**Не проверено.** Запуск движка в этой среде заблокирован, поэтому нет ни замера времени на глубину, ни проверки на телефоне. Нет и проверки `SharedArrayBuffer` в WKWebView (Capacitor) и Android WebView.

**Где движок нужен в академии:**
- «Доиграй позицию против компьютера»;
- «Проверь мой ход, если он отличается от решения».

Для обычных задач Lichess движок не нужен: решения единственные. Исключение — мат в 1, где засчитываем любой мат, а это проверяет chess.js через `isCheckmate()`.

### 3.4. Наборы фигур (SVG)

Источник лицензий — `COPYING.md` lila [прочитано: https://github.com/lichess-org/lila/blob/master/COPYING.md], если не указано иное.

| Набор | Автор | Лицензия | Можно ли нам |
|---|---|---|---|
| **cburnett** | Colin M.L. Burnett | lila: GPLv2+. **Wikimedia Commons**, `File:Chess_klt45.svg`: шаблон `{{self|GFDL|migration=relicense|BSD|GPL}}` [прочитано: https://commons.wikimedia.org/wiki/File:Chess_klt45.svg]; тот же шаблон стоит у остальных 11 файлов набора `Chess_{q,r,b,n,p}lt45`, `Chess_{k,q,r,b,n,p}dt45` (проверено по wikitext); шаблон `{{BSD}}` по умолчанию означает 3-clause [прочитано: https://commons.wikimedia.org/wiki/Template:BSD]. API Commons показывает `LicenseShortName: CC BY-SA 3.0`; заголовок `standard.svg` в cm-chessboard тоже пишет CC BY-SA 3.0 | **Да**. Брать файлы с Commons, указать автора; можно выбрать BSD-3 (разрешительная) или CC BY-SA 3.0. Три источника называют разные лицензии; первоисточник — страница автора на Commons |
| merida | Armando Hernandez Marroquin | GPLv2+ | Только если приложение под GPL |
| **alpha** | Eric Bentzen | **несвободная**: «free for personal non commercial use» | Нет |
| **staunty** (входит в пакет cm-chessboard; README называет его набором по умолчанию, но в коде по умолчанию `standard.svg` — исправлено при проверке) | sadsnake1 | **CC BY-NC-SA 4.0** | Только некоммерческое использование с share-alike; лучше не брать |
| california, maestro, fresca, cardinal, icpieces, gioco, tatiana, dubrovny, anarcandy, cooke, monarchy, horsey и др. | разные | CC BY-NC-SA 4.0 | Нежелательно (NC) |
| chessnut | Alexis Luengas | Apache 2.0 | Да |
| fantasy, spatial, celtic | Maurizio Monge | MIT | Да |
| rhosgfx | RhosGFX | CC0 1.0 | Да |
| kiwen-suwi, Firi | neverRare; James Faure | CC BY 4.0 | Да, с атрибуцией |
| shapes | flugsio | CC BY-SA 4.0 | Да, с атрибуцией и share-alike |
| mpchess | Maxime Chupin | GPLv3+ | Только под GPL |
| leipzig, companion, chess7 | — | «freeware», без явной свободной лицензии | Нет |

Ещё есть `deverac/piece-packager`, 80+ наборов в формате cm-chessboard (упомянут в README cm-chessboard). Лицензии этих наборов не проверял.

Шашки по DESIGN.md — простые круги (`#FFFFFF` и `#1D1B3A`), их рисуем сами.

---

## 4. Санити-проверка (выполнено)

Папка: `/private/tmp/claude-501/s/245114218064/scratchpad/chess-research/chess-libs/`. Окружение: Node v22.19.0, npm 10.9.3, установлен `chess.js@1.4.0` (BSD-2-Clause).

Скрипт `sanity.mjs` берёт стартовую позицию и задачу `00Mbv` из скачанного куска базы Lichess. Вывод дословно:

```
chess.js version: 1.4.0
start FEN: rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1
legal moves from start: 20

loaded FEN valid: true turn: b
opponent move (setup): Nxc4 -> position shown to player: 2k2b1r/pp3ppp/8/BN2p1P1/2n1Nn1P/8/PP3P2/2KR4 w - - 0 25
legal moves for player: 39 Bb6 Bc7 Bd8 Bb4 Bc3 Bd2 Be1 Nxa7+ Nc7 Nbd6+ Nd4 Nbc3 Na3 g6 Nc5 Ned6+ Nf6 Ng3 Nd2 Nec3 h5 a3 a4 b3 b4 f3 Kc2 Kb1 Rd2 Rd3 Rd4 Rd5 Rd6 Rd7 Rd8# Re1 Rf1 Rg1 Rh1
solution move: Rd8# lan: d1d8
isCheck: true isCheckmate: true isGameOver: true

illegal move throws: Invalid move: Ka1
history: Nxc4 Rd8# | undo -> Rd8# | isCheckmate after undo: false
validateFen(bad): {"ok":false,"error":"Invalid FEN: missing white king"}
```

Что видно:
- в 1.x `move()` на нелегальном ходе **бросает исключение**, а не возвращает `null`, это нужно учесть в UI;
- `move()` принимает объект `{from, to, promotion}`, поэтому UCI из базы Lichess переводится одной строкой;
- `validateFen` возвращает понятную ошибку.

Массовая проверка (`validate_sample.mjs`), все строки куска:

```
{ ok: 159217, bad: 0, mateTotal: 50715, mateEndsInCheckmate: 50715,
  promotions: 5953, castles: 920, enPassant: 337, ms: 93023 }
```

Все решения легальны в chess.js, включая превращения, рокировки и взятия на проходе. Все 50 715 задач с темой `mate` заканчиваются матом по `isCheckmate()`.

Бандлы (`esbuild 0.28.2`, min / gzip -9):

| Пакет | min | gzip |
|---|---|---|
| chess.js 1.4.0 | 36 615 | 12 635 |
| chessops 0.15.2 (chess+fen+san+util) | 23 818 | 7 627 |
| @lichess-org/chessground 10.5.0 | 33 250 | 12 200 |
| cm-chessboard 8.15.8 (ядро) | 34 284 | 8 427 |

Stockfish lite-single скачан и измерен (см. 3.3), но **не запускался**: среда заблокировала исполнение.

---

## 5. Рекомендации

| Задача | Рекомендация | Запасной вариант | Обоснование |
|---|---|---|---|
| Правила шахмат | **chess.js 1.4.0** (BSD-2) | chessops (GPL-3), если приложение будет открытым под GPL и понадобится дерево вариантов PGN | Проверено на 159 тыс. задач Lichess; 12,6 КБ gzip; без копилефта |
| Отрисовка доски | **Свой SVG или CSS-grid компонент N×N**, общий для шахмат 8×8, шашек 8×8 и 10×10; подсветки, темы и рамка из DESIGN.md | react-chessboard (MIT), только при выборе React 19 и после прототипа 10×10 | chessground (GPL, 8×8) и cm-chessboard (MIT, 8×8 в коде) не покрывают 10×10 и требуют подгонки стиля |
| Ввод ходов | Pointer Events: «тап-тап» и drag, зона ≥44px, превращение пешки своим диалогом в стиле дизайна | — | Мобильный UX; одинаково для трёх игр |
| Движок | **Stockfish 19 lite single-threaded** (nmrugg, GPL-3) в Web Worker, грузить лениво, только на экранах «доиграть» и «проверить ход» | Многопоточный lite при хостинге с COOP/COEP | Работает на любом статическом хостинге; 1,2 МБ gzip; для задач не нужен |
| Эндшпиль | API **tablebase.lichess.org** онлайн (без ключа, CORS `*`), кэш ответов; в офлайне — линии, записанные в урок при сборке | — | Локальные Syzygy 3–5 фигур весят 939 MiB |
| Задачи | **База задач Lichess (CC0)**, скрипт сборки → JSON по темам и корзинам рейтинга, проверка chess.js | HF Parquet `Lichess/chess-puzzles` | 6,2 млн задач; 6000 задач ≈290 КБ gzip |
| Дебюты | **lichess-org/chess-openings (CC0)** для ECO, названий и линий | — | Русские названия переводить самим: в Wikidata только 147 |
| Темы задач по-русски | Свои тексты на основе CC0-ключей из `puzzleTheme.xml` | — | `ru-RU.xml` под CC0-исключение не попадает |
| Фигуры | **cburnett с Wikimedia Commons** (выбрать BSD-3, указать автора) или свой набор в «плоском» стиле дизайна | chessnut (Apache-2.0), rhosgfx (CC0), fantasy (MIT) | Не брать staunty (NC-SA, входит в пакет cm-chessboard; по умолчанию в коде cm-chessboard стоит `standard.svg`, исправлено при проверке) и alpha (несвободный) |
| Партии для иллюстраций | Lichess games DB (CC0); партии трансляций — только с атрибуцией (CC BY-SA 4.0) | — | Разные лицензии у двух наборов |

### Лицензионные развилки

- **Без копилефта:** chess.js + своя доска + CC0-данные + фигуры BSD/MIT/CC0. Остаётся одна GPL-часть — Stockfish.
- **Stockfish (GPL-3).** Публикуя приложение с движком, нужно приложить текст GPL и дать доступ к исходникам движка: ссылки на репозитории stockfish.js и Stockfish плюс сами файлы. Распространяется ли GPL на всё приложение, если движок — отдельный worker-файл и общается по UCI через `postMessage`? Это юридическая интерпретация, здесь она **не решена**.
- **chessground.** README отвечает однозначно: совмещённая работа распространяется только под GPL, исходники нужно открыть пользователям сайта. Для chessops (тоже GPL-3.0+) README этого прямо не пишет; что вывод тот же — моё прочтение.
- Если репозиторий приложения будет публичным под GPL-3.0, все GPL-развилки снимаются. Это решение за пользователем.

---

## Источники

Открытые в этой сессии:
- [прочитано: https://database.lichess.org/] — база задач, оценки, партии, трансляции, лицензии
- [прочитано: https://database.lichess.org/lichess_db_puzzle.csv.zst] — заголовки HTTP и первые 8 МБ файла
- [прочитано: https://github.com/lichess-org/chess-openings] — README, лицензия (через raw и GitHub API)
- [прочитано: https://raw.githubusercontent.com/lichess-org/chess-openings/master/a.tsv] (и b–e.tsv, подсчёт строк)
- [прочитано: https://github.com/lichess-org/lila-tablebase] — README, API, лицензия
- [прочитано: https://tablebase.lichess.org/standard?fen=4k3/6KP/8/8/8/8/7p/8_w_-_-_0_1] — живой ответ и заголовки
- [прочитано: https://syzygy-tables.info/], [прочитано: https://syzygy-tables.info/metrics], [прочитано: https://syzygy-tables.info/legal]
- [прочитано: https://github.com/lichess-org/api/blob/master/doc/specs/lichess-api.yaml] и разделы `tags/tablebase/standard.yaml`, `tags/openingexplorer/masters.yaml`
- [прочитано: https://explorer.lichess.org/masters?play=e2e4] — ответ без токена
- [прочитано: https://github.com/lichess-org/lila/blob/master/COPYING.md]
- [прочитано: https://github.com/lichess-org/lila/blob/master/translation/source/puzzleTheme.xml]
- [прочитано: https://github.com/lichess-org/lila/blob/master/translation/dest/puzzleTheme/ru-RU.xml]
- [прочитано: https://github.com/lichess-org/lila/blob/master/ui/learn/src/stage/list.ts]
- [прочитано: https://github.com/lichess-org/lila/blob/master/modules/practice/src/main/PracticeStructure.scala]
- [прочитано: https://huggingface.co/datasets/Lichess/chess-puzzles], [прочитано: https://huggingface.co/datasets/Lichess/chess-openings-translations], [прочитано: https://huggingface.co/datasets/Lichess/puzzle-themes], [прочитано: https://huggingface.co/api/datasets?author=Lichess]
- [прочитано: https://github.com/jhlywa/chess.js], [прочитано: https://jhlywa.github.io/chess.js/]
- [прочитано: https://github.com/niklasf/chessops]
- [прочитано: https://github.com/lichess-org/chessground]
- [прочитано: https://github.com/shaack/cm-chessboard] (README и файлы пакета 8.15.8: LICENSE, `assets/pieces/*.svg`, `src/model/Position.js`, `src/view/ChessboardView.js`)
- [прочитано: https://github.com/Clariity/react-chessboard] (README и `.d.ts` пакета 5.12.4)
- [прочитано: https://github.com/oakmac/chessboardjs]
- [прочитано: https://github.com/nmrugg/stockfish.js] и файлы `https://github.com/nmrugg/stockfish.js/releases/download/v19.0.2/stockfish-19-lite-single.{js,wasm}` (скачаны и измерены)
- [прочитано: https://github.com/lichess-org/stockfish-web]
- [прочитано: https://github.com/gzuidhof/coi-serviceworker]
- [прочитано: https://commons.wikimedia.org/wiki/File:Chess_klt45.svg] (wikitext и extmetadata через API), [прочитано: https://commons.wikimedia.org/wiki/Template:BSD]
- Реестр npm через `npm view` — версии, лицензии, даты: [прочитано: https://registry.npmjs.org/chess.js], [прочитано: https://registry.npmjs.org/chessops], [прочитано: https://registry.npmjs.org/@lichess-org/chessground], [прочитано: https://registry.npmjs.org/cm-chessboard], [прочитано: https://registry.npmjs.org/react-chessboard], [прочитано: https://registry.npmjs.org/@chrisoakman/chessboardjs], [прочитано: https://registry.npmjs.org/@chrisoakman/chessboard2], [прочитано: https://registry.npmjs.org/stockfish], [прочитано: https://registry.npmjs.org/stockfish.js], [прочитано: https://registry.npmjs.org/@lichess-org/stockfish-web], [прочитано: https://registry.npmjs.org/coi-serviceworker], [прочитано: https://registry.npmjs.org/@mliebelt/pgn-parser] (Apache-2.0, 1.5.0; дальше метаданных не смотрел)
- Метаданные GitHub API (лицензия, дата push): [прочитано: https://api.github.com/repos/official-stockfish/Stockfish] (GPL-3.0), [прочитано: https://api.github.com/repos/syzygy1/tb] (GPL-2.0), [прочитано: https://api.github.com/repos/jdart1/Fathom] (MIT), [прочитано: https://api.github.com/repos/niklasf/shakmaty-syzygy] (GPL-3.0, archived), [прочитано: https://api.github.com/repos/ornicar/lichess-puzzler] (AGPL-3.0), [прочитано: https://api.github.com/repos/niklasf/python-chess] (GPL-3.0), [прочитано: https://api.github.com/repos/oakmac/chessboard2] (ISC)

Не открытые:
- [известно, не открывал: https://lichess.org/terms-of-service] — Cloudflare 403; использован только сниппет поиска
- [известно, не открывал] — документация GitHub Pages о заголовках; `_headers` в Cloudflare Pages и Netlify; yacpdb; PDB «Die Schwalbe»; Project Gutenberg; лицензии `deverac/piece-packager`; draughtsground и библиотеки lidraughts.

---

## Что не покрыто

1. **Правила Lichess о студиях** — первоисточник не открыт (Cloudflare 403, архив не разрешили). Формулировка о лицензии на пользовательский контент взята из сниппета поиска. Лицензия студий и глав «Практики» (233 главы) **не установлена**.
2. **Stockfish WASM не запускался** — исполнение заблокировано средой. Нет замеров скорости и силы lite-сборки на телефоне, нет проверки `SharedArrayBuffer` и COOP/COEP в WKWebView (iOS) и Android WebView, нет проверки, как `coi-serviceworker` уживается с SW нашей PWA.
3. **Ограничение заголовков на GitHub Pages** подтверждено только README `coi-serviceworker`. Документацию GitHub Pages и `_headers` у Cloudflare Pages и Netlify не открывал.
4. **Числа по задачам** посчитаны на первых 159 217 строках (≈2,56%). Оценки на всю базу — экстраполяция. Кусок взят по порядку `PuzzleId`, не случайной выборкой.
5. **react-chessboard** не рендерился. Поддержка 10×10 и шашек выведена из `.d.ts`, размер бандла не мерил.
6. **chessops** только собран в бандл, не запускался.
7. Лицензия `lichess-org/stockfish-web`: npm пишет AGPL-3.0-or-later, GitHub — GPL-3.0. Не разрешено.
8. Наборы `piece-packager`, yacpdb, PDB «Die Schwalbe», книги Project Gutenberg — не проверены.
9. Список выпусков stockfish.js через GitHub API не получен (rate limit). Размеры взяты по прямым ссылкам из README.
10. Шашечные библиотеки, движки и данные (русские 8×8, международные 10×10) — вне этого направления. Отмечу только: chessground и cm-chessboard 10×10 не поддерживают (видно по коду), react-chessboard — возможно (по типам), chessboard.js не проверял.
11. Для этапа «Стратегия» открытого размеченного набора задач не найдено. Источник содержания для него — открытый вопрос плана.
12. Обозреватель дебютов (`explorer.lichess.org`) по спецификации требует OAuth2, но ответил без токена. Как долго это продлится, неизвестно.

---

## Проверка

Независимая перепроверка, 2026-12-11. Все источники открыты заново через `curl`, `npm pack` и `gh api`; выводы отчёта не использовались. Номера строк указаны по скачанным файлам.

| Утверждение | Вердикт | Доказательство |
|---|---|---|
| c1. База задач Lichess: 6 217 718 задач, обновление 2026-12-02, CC0, поля CSV | подтверждено | https://database.lichess.org/#puzzles — «6,217,718 chess puzzles, rated, and tagged», «This file was last updated on 2026-12-02», список полей `PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate`; в шапке страницы: «Database exports are released under the Creative Commons CC0 license. Use them for research, commercial purpose, publication, anything you like.» HEAD файла: `content-length: 311006374`, `last-modified: Tue, 01 Dec 2026 20:55:29 GMT` |
| c2. FEN до хода соперника, решение со второго хода, UCI, исключение для мата в 1 | подтверждено | https://database.lichess.org/#puzzles, раздел Notes: «Moves are in UCI format…», «All player moves of the solution are "only moves"… An exception is made for mates in one: there can be several. Any move that checkmates should win the puzzle», «FEN is the position before the opponent makes their move…». Дополнительно: в скачанном куске у 742 из 23 476 задач `mateIn1` больше одного матующего хода (перебор в chess.js 1.4.0), так что правило «любой мат» действительно нужно |
| c3. chess-openings: CC0; колонки eco, name, pgn; в `dist/` ещё uci и epd; английские названия «Семейство: Вариант, Подвариант» | подтверждено | https://raw.githubusercontent.com/lichess-org/chess-openings/master/README.md — таблица полей (строки 7–13: uci и epd только в `dist/`, «Opening name (English language)»), раздел Conventions («Opening family: Variation, Subvariation, ...»), раздел Copyright (CC0). `gh api repos/lichess-org/chess-openings` → `CC0-1.0`, pushed 2026-11-20. `wc -l a…e.tsv` = 3870 строк с пятью заголовками, то есть 3865 записей |
| c4. chess.js — BSD-2-Clause, © 2025 Jeff Hlywa | подтверждено | https://raw.githubusercontent.com/jhlywa/chess.js/master/LICENSE, строка 1: «Copyright (c) 2025, Jeff Hlywa», дальше текст BSD с двумя условиями; https://raw.githubusercontent.com/jhlywa/chess.js/master/package.json, строка 5: `"license": "BSD-2-Clause"`, версия 1.4.0; в npm 1.4.0 опубликована 2025-06-14, зависимостей нет |
| c5. chessground — GPL-3.0-or-later, цитата из README | подтверждено | https://raw.githubusercontent.com/lichess-org/chessground/master/README.md, строки 14–18 — цитата совпадает дословно; package.json: `"license": "GPL-3.0-or-later"`, 10.5.0; LICENSE — GNU GPL v3. 8×8 зашито: https://raw.githubusercontent.com/lichess-org/chessground/master/src/types.ts, строки 109–110 (`files` a–h, `ranks` 1–8) |
| c6. cm-chessboard (MIT) по умолчанию использует staunty; staunty CC BY-NC-SA 4.0, alpha несвободный; 8×8 в Position.js и ChessboardView.js | опровергнуто | По умолчанию стоит **не staunty**: https://raw.githubusercontent.com/shaack/cm-chessboard/master/src/Chessboard.js, строка 52 — `file: "pieces/standard.svg"`; то же в пакете 8.15.8 (`src/Chessboard.js:52`) и в README, в блоке «Below is the default configuration». Спрайт `standard.svg` — фигуры Cburnett/Rfc1394 с Wikimedia, в заголовке CC BY-SA 3.0. Слово «default» про staunty есть только в прозе README, раздел «Piece sets»; это противоречит коду. Остальное верно: MIT (package.json, LICENSE в пакете 8.15.8); staunty CC BY-NC-SA 4.0 (https://raw.githubusercontent.com/lichess-org/lila/master/COPYING.md, строка 60, плюс заголовок `assets/pieces/staunty.svg`); alpha — «free for personal non commercial use» (COPYING.md, строка 92, раздел non-free); 8×8 зашито в `src/model/Position.js:14,79,126` и `src/view/ChessboardView.js:157–158,207,275,476–480` пакета 8.15.8. Текст отчёта исправлен в §0 п. 7, в таблице §3.2, в таблице §3.4 и в §5 |
| c7. Stockfish.js 19: движок GPL-3, остальное MIT; lite single на любом статическом хостинге; COOP/COEP для многопоточных; iOS 16+ и Android | подтверждено | https://raw.githubusercontent.com/nmrugg/stockfish.js/master/README.md: строки 13–19 (таблица сборок), 23 (COOP `same-origin` + COEP `require-corp`), 30 («most likely, you should use the `lite single-threaded` engine»), 32 («Windows 10+/macOS 11+/iOS 16+/Linux/Android»), 91 («works on any static host with no special configuration»), 150–152 (лицензия). В npm `stockfish` 19.0.2: license GPL-3.0, опубликован 2026-12-10, распакованный размер 205 117 548 байт |
| c8. lite-single wasm 1 845 971 байт (gzip -9 1 201 901), js 28 360 байт | подтверждено | Заново скачаны https://github.com/nmrugg/stockfish.js/releases/download/v19.0.2/stockfish-19-lite-single.wasm и `.js`: `wc -c` → 1 845 971 и 28 360; `gzip -9 -c … \| wc -c` → 1 201 901 и 11 434; `file` → «WebAssembly (wasm) binary module version 0x1». Движок при проверке тоже не запускался |
| c9. tablebase.lichess.org: без авторизации, CORS `*`, category/dtz/dtm, ходы от лучшего, 200 и max-age=1209600 | подтверждено | Живой запрос https://tablebase.lichess.org/standard?fen=4k3/6KP/8/8/8/8/7p/8_w_-_-_0_1 → `HTTP/2 200`, `access-control-allow-origin: *`, `cache-control: max-age=1209600`, `category: win`, `dtz: 1`, `dtm: 17`, первый ход `h8=Q+`. Спецификация https://raw.githubusercontent.com/lichess-org/api/master/doc/specs/tags/tablebase/standard.yaml: строка 11 (`url: https://tablebase.lichess.org`), строка 16 (`security: []`). Порядок ходов: https://raw.githubusercontent.com/lichess-org/lila-tablebase/master/README.md, строка 47 — «information about legal moves, best first» |
| c10. Syzygy: 3–5 фигур 939,0 MiB (378,1 + 560,9), 6 фигур 149,2 GiB, 7 фигур 16,7 TiB | подтверждено | https://syzygy-tables.info/, раздел Download: «3-5 145 378.1 MiB 560.9 MiB 939.0 MiB; 6 365 67.8 GiB 81.4 GiB 149.2 GiB; 7 1001 8.5 TiB 8.3 TiB 16.7 TiB». Вывод «нереально для PWA» — оценка, а не факт, но обоснованная |
| c11. Cburnett на Commons: `{{self\|GFDL\|migration=relicense\|BSD\|GPL}}`, BSD по умолчанию 3-clause, метаданные CC BY-SA 3.0, в lila GPLv2+ | подтверждено | https://commons.wikimedia.org/w/index.php?title=File:Chess_klt45.svg&action=raw, строка 12; тот же шаблон у `Chess_qdt45`, `Chess_pdt45`, `Chess_nlt45` (выборочно). https://commons.wikimedia.org/w/index.php?title=Template:BSD&action=raw — `{{{version\|3}}}`, то есть по умолчанию 3-clause. API extmetadata для `File:Chess_klt45.svg`: `LicenseShortName: CC BY-SA 3.0`. https://raw.githubusercontent.com/lichess-org/lila/master/COPYING.md, строка 41: `public/piece/cburnett … GPLv2+` |
| c12. Из переводов под CC0 в COPYING.md указан только `translation/source/puzzleTheme.xml`, ru-RU.xml относится к AGPL lila | подтверждено | https://raw.githubusercontent.com/lichess-org/lila/master/COPYING.md: строка 84 — `translation/source/puzzleTheme.xml … CC0 1.0`; строки 3–4 — всё, что не указано в исключениях, относится к lila (AGPL-3.0+, строки 9–12). Уточнение: в COPYING.md есть и другие CC0-позиции (набор `rhosgfx`, строка 48; SVG в `ui/learn/src/apple.ts`, строка 78), но среди файлов переводов под CC0 только source-файл. https://raw.githubusercontent.com/lichess-org/lila/master/translation/dest/puzzleTheme/ru-RU.xml — собственной лицензии в шапке нет, перевод есть («Завлечение», «Мат Анастасии») |
| c13. chess-openings-translations: Wikidata от 12.05.2026, CC0, для `lang='ru'` 147 строк | подтверждено | https://huggingface.co/datasets/Lichess/chess-openings-translations/raw/main/README.md — `license: cc0-1.0`, «pulled from Wikidata … on May 12th, 2026». Запрос `https://datasets-server.huggingface.co/filter?dataset=Lichess/chess-openings-translations&config=default&split=train&where="lang"='ru'` → `num_rows_total: 147`. Для сравнения, тот же запрос с `lang='en'` → 269 строк в этом наборе |
| c14. react-chessboard 5.12.4: MIT, React ^19, @dnd-kit, опции chessboardRows/Columns, squareRenderer, pieces | подтверждено | `npm pack react-chessboard@5.12.4`: package.json — `"license": "MIT"`, dependencies `@dnd-kit/core ^6.3.1`, `@dnd-kit/modifiers ^9.0.0`, peer `react ^19.0.0`, `react-dom ^19.0.0`; LICENSE — MIT; `dist/ChessboardProvider.d.ts:69` (`pieces?: PieceRenderObject`), `:72–73` (`chessboardRows?`, `chessboardColumns?`), `:112` (`squareRenderer?`). Рендер 10×10 при проверке тоже не делался |
| c15. Все 159 217 решений из первых 8 МБ воспроизводятся в chess.js 1.4.0; 5953 превращения, 920 рокировок, 337 взятий на проходе; 50 715 задач `mate` кончаются матом | подтверждено | Заново: `curl -r 0-8000000 https://database.lichess.org/lichess_db_puzzle.csv.zst`, затем `zstd -dc` → 159 216 полных строк плюс последняя, обрезанная в поле OpeningTags (её FEN, Moves и Themes целы). Свой скрипт на chess.js 1.4.0 (`move({from,to,promotion})` по каждому UCI-ходу): `ok 159217, bad 0, mateTotal 50715, mateEnds 50715, promotions 5953, castles 920, enPassant 337`. Время моего прогона (256 с) с 93 с отчёта не сравнимо: мой скрипт дополнительно перебирал все маты в `mateIn1`. Попутно совпали корзины рейтинга из §2.1 (136 / 15 907 / 43 421 / 37 698 / 31 908 / 20 946 / 8 659 / 542) и задача `00Mbv` (строка 601 куска) |

**Попутно подтверждено:** 418 731 891 оценённая позиция и CC BY-SA 4.0 у партий трансляций (https://database.lichess.org/); HF `Lichess/chess-puzzles`: 6 157 341 задача, «last updated on October 7th, 2026», cc0-1.0 (https://huggingface.co/datasets/Lichess/chess-puzzles/raw/main/README.md); «Our collection of puzzles is in the public domain» (https://raw.githubusercontent.com/lichess-org/api/master/doc/specs/lichess-api.yaml, строка 239); chessops 0.15.2 — `GPL-3.0-or-later` (package.json). Список ключей тем сверен с `puzzleTheme.xml` (https://raw.githubusercontent.com/lichess-org/lila/master/translation/source/puzzleTheme.xml): совпадает; строка `promotePawnToQueenRookOrMinor` (строка 118) — текст-подсказка, а не тема, в данных задач её нет.

**Не перепроверялось** (вердикта нет, в тексте не помечено): README chessops и вывод про GPL; лицензия `@lichess-org/stockfish-web` и его README; `coi-serviceworker`; `totalChapters = 233` в PracticeStructure.scala; 64 темы в HF `Lichess/puzzle-themes`; OAuth2 у `explorer.lichess.org/masters`; `ui/learn`; размеры бандлов esbuild; счётчики тем и фильтр «качественной» задачи; 6000 задач ≈ 290 КБ gzip.

**Общее:** признаков выдуманных источников не найдено, все открытые мной URL существуют и содержат процитированный текст. Цитаты помечены [прочитано], позиции (`00Mbv`, FEN из README tablebase) взяты из данных с указанием источника. Раздел «Что не покрыто» на месте. Сниппет о правилах Lichess (§2.5) честно помечен как [известно, не открывал].
