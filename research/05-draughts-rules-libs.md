# 05 — Движок правил шашек (русские 8×8 и международные 10×10): JS/TS-библиотеки, проверка исполнением, движки для анализа и ботов

Дата исследования: 2026-12-11. Все тесты запускались локально (Node v22.19.0). Скрипты, логи и установленные пакеты лежат в
`/private/tmp/claude-501/s/245114218064/scratchpad/chess-research/draughts-libs/` (`tests/` — тесты и адаптеры, `lib-*` — пакеты, каждый в своей папке, `src-docs/` — скачанные первоисточники правил).

---

## 0. Короткий итог

1. **Есть две библиотеки, которые прошли все проверки правил для обоих вариантов**: `@johnmorrisdotca/narabe@1.5.0` (TypeScript, MIT) и `scaladraughts.js`: это движок правил lidraughts, собранный через Scala.js (исходники MIT). Обе прошли 13 из 13 синтетических проверок и совпали с эталоном на 12 000 случайных позиций каждого варианта.
2. **Ни одну из двух нельзя взять «как есть» для приложения с задачами.**
   - **narabe:**
     - нет публичного API, чтобы поставить произвольную позицию: нет ни FEN, ни функции setup. Позиции в тестах я собирал вручную как объект `GameState`;
     - нет FEN, PDN и нумерации 1–50;
     - буквы колонок идут «как в го», без I. Поэтому вертикаль i на доске 10×10 называется `J`: `pointName(10,{row:0,col:8})` → `"J10"`;
     - пакету около 10 недель, один автор, 9 релизов.
   - **scaladraughts.js:**
     - 671 КБ (160 КБ в gzip);
     - работает как Web Worker с асинхронным API сообщений;
     - последнее обновление в 2023 году;
     - готовая сборка лежит не только в репозитории lidrobile (лицензия GPL-3.0): тот же файл (тот же git-blob `8ab9e81…`, 671 246 Б) закоммичен в корень MIT-репозитория `RoepStoep/scaladraughtsjs` (исправлено при проверке). Собирать из исходников на Scala.js (sbt + JVM) нужно только для правок; сборку из исходников никто не проверял.
3. **Только международные 10×10.** Корректны `draughts.js@0.1.0` (Kato-111, MIT) и `@jortvl/draughts@0.4.2` (MPL-2.0; README прямо пишет «not yet production-ready»).
   - Популярный пакет `draughts@0.2.1` (shubhendusaurabh, MPL-2.0) содержит **ошибку**: дамка без взятия ходит только на одну клетку.
4. **Только русские 8×8.** Корректен генератор ходов `damka` (antonmedv, MIT): прошёл 7 из 7 проверок и 12 000 из 12 000 случайных позиций. В нём также есть альфа-бета-поиск и таблицы эндшпиля до 5 фигур.
   - `boardly-russian-checkers-engine` (MIT) нарушает обязанность дамки продолжать взятие.
5. **Некорректна:** `dawikk-draughts` (в русском варианте включено «правило большинства», нет превращения в дамку во время взятия, взятие дамкой сломано). **Не по теме:** `rapid-draughts` — это только английские шашки, его я не тестировал.
6. **Движки.**
   - **Scan 3.1** (GPL-3.0): протоколы Hub v2 и DXP, есть сборки WASM и asm.js от lidraughts. **Русских шашек нет**: в Scan есть только normal, killer, bt, frisian, losing. Lidraughts в браузере отключает анализ движком для `russian` и `brazilian`.
   - **Kingsrow:** бесплатная программа, работает только под Windows: версии 8×8 — DLL-движок к CheckerBoard, версия 10×10 — Windows-программа Kingsrow International (исправлено при проверке). Об исходниках движка на сайте автора ничего нет, опубликованы только исходники драйверов эндшпильных баз (egdb). Встроить в PWA нельзя.
   - **Для русских шашек** единственный найденный открытый (MIT) и проверенный по правилам вариант — движок `damka`.
7. **Рекомендация:**
   - **основная** — своё ядро правил на TypeScript, примерно 0,9–1,3 тыс. строк кода плюс 1,0–1,5 тыс. строк тестов. narabe, Kato draughts.js и damka используем как оракулы в CI;
   - **запасная** (для прототипа за 1–2 дня) — narabe 1.5.0 «за фасадом» с закреплённой версией. Подробности в разделе 7.

---

## 1. Что именно проверялось: правила из первоисточников

Чтобы проверки различали библиотеки, нужны правила, в которых варианты расходятся и которые часто реализуют с ошибками. Каждое правило ниже взято из официального текста, который я открыл.

### 1.1 Международные шашки (FMJD, Annex 1) [прочитано: https://www.fmjd.org/docs/Annex_1.pdf] — PDF скачан curl, текст извлечён через pdftotext

- **2.6:** тёмные поля нумеруются 1–50 по рядам слева направо, начиная с верхнего ряда. Поля 1–5 и 46–50 — это поля превращения. Концы большой диагонали — 5 и 46.
- **2.8:** чёрные стоят на 1–20, белые на 31–50.
- **3.9:** дамка ходит на любое свободное поле диагонали («on a distant free square»).
- **4.1:** брать можно «both forwards and backwards».
- **4.3 и 4.6:** дамка бьёт «close or in the distance». После последней взятой фигуры она встаёт на поле «by choice».
- **4.8:** «it is forbidden to pass over the same piece of the opponent more than once». Проходить одно и то же пустое поле несколько раз разрешено.
- **4.11:** «The opponent's pieces can only be lifted from the board after the completion of the multiple capture».
- **4.13:** «The capture of the largest number of pieces has priority and is obligatory… A king, like a man, counts as one piece».
- **4.15:** «a man who passes during a multiple capture, over a square of his opponent's promotion row, but ends on another row, remains a man».

### 1.2 Русские шашки (Правила вида спорта «шашки», приказ Минспорта России от 17.03.2022 № 201, раздел 6.1) [прочитано: https://legalacts.ru/doc/pravila-vida-sporta-shashki-utv-prikazom-minsporta-rossii-ot_1/]

- **6.1.4.5:** дамка ходит на любое свободное поле диагонали.
- **6.1.5.3:** взятие обязательно, «производится как вперед, так и назад».
- **6.1.5.6:** дамка «должна быть обязательно перенесена через вторую, третью и т.д. шашку и занять любое свободное поле на той же диагонали за последней взятой шашкой».
- **6.1.5.9 и 6.1.5.12:** нельзя «переносить свою шашку через одну и ту же шашку соперника более одного раза». Взятые шашки снимаются «только после завершения последовательного взятия».
- **6.1.5.14:** «При возможности взятия по двум и более направлениям… выбор, вне зависимости от количества или качества снимаемых шашек… предоставляется берущему». Значит, правила большинства нет.
- **6.1.5.15:** простая, которая во время взятия дошла до последнего ряда, «обязана тем же ходом продолжать бой, но уже на правах дамки».
- **6.1.5.17:** правило «турецкого удара» с тремя примерами (рисунки 4–6). Текст примеров я использовал для синтетических позиций e1/e2, см. раздел 3.
- **6.1.6:** официальная нотация **буквенно-цифровая** (a1–h8; «a» — крайняя левая вертикаль со стороны белых). Начальная позиция белых: «a1, a3, b2, c1, c3, d2, e1, e3, f2, g1, g3, h2». Нумерации 1–32 в федеральных правилах **нет**.

### 1.3 Как трактовать выбор поля приземления дамки (существенно для русских шашек)

Ни один текст прямо не говорит: «дамка обязана встать на поле, с которого бой продолжается». Но формулировки задают обязанность продолжать:
- Минспорт 6.1.5.5–6.1.5.6: «должна быть обязательно перенесена через вторую…»;
- FMJD-64, ст. 4.6: «he is obliged to pass over that second piece, if needed turning a corner towards the piece that can be taken» [прочитано: https://fmjd64.org/rules-of-the-game/].

Lidraughts (`scaladraughts`), narabe и damka независимо друг от друга реализуют **строгое** прочтение: если с одного из полей приземления можно бить дальше, остановиться на поле без продолжения нельзя.
- В `RULES.md` у damka это записано явно: «it may not stop on a square from which no capture is possible while another landing square offers one».
- В исходнике narabe (`checkersCaptures.ts`): «A flying king that takes a piece and could land on several squares must land on one from which it can take again».

Поэтому эталон для русских шашек в моих тестах строгий. Нестрогий вариант я тоже считал и показываю отдельно как `lax`.

---

## 2. Кандидаты

Источники метаданных: `npm view` (версия, лицензия, даты), `api.npmjs.org/downloads/point/last-month` (загрузки за 10.11–09.12.2026), GitHub API (`gh api repos/…`).

| Пакет / репозиторий | Версия | Лицензия | Последнее обновление | Загрузок в месяц | Язык | Варианты (по заявлению) | Проверял? |
|---|---|---|---|---|---|---|---|
| `@johnmorrisdotca/narabe` (github johnmorrisdotca/narabe) | 1.5.0 | MIT (файл LICENSE: «Copyright (c) 2026 John Morris») | npm 2026-12-05, push 2026-12-11; репозиторий создан 2026-09-30; 1★ | 939 | TS | 48 игр, из шашек: `checkers`, `internationalDraughts`, `russianDraughts`, `brazilianDraughts`, `canadianCheckers`, `poolCheckers` | да |
| `scaladraughts.js` (RoepStoep/scaladraughtsjs + RoepStoep/scaladraughts) | сборка из `lidrobile/www/vendor/scaladraughts.js` | MIT для scaladraughtsjs (LICENSE: «Copyright (c) 2016 Vincent Velociter») и для scaladraughts (LICENSE: «Copyright (c) 2012-2014 Thibault Duplessis»). Репозиторий lidrobile, откуда взята готовая сборка, — GPL-3.0; тот же файл (тот же blob) лежит в корне MIT-репозитория scaladraughtsjs (исправлено при проверке) | push 2023-09-06 | — (нет в npm) | Scala → JS (Scala.js), Web Worker | в коде есть variant/Standard, Russian, Brazilian, Frisian, Frysk, Antidraughts, Breakthrough, FromPosition | да |
| `draughts.js` (Kato-111/draughts.js) | 0.1.0 | MIT («Copyright (c) 2026 the draughts.js authors») | 2026-10-31; 0★ | 158 | TS | только международные (README: «follows the official rules of international draughts in FMJD Annex 1») | да |
| `draughts` (shubhendusaurabh/draughts.js) | 0.2.1 | MPL-2.0 | npm 2025-08-06, push 2026-11-04; 31★ | 1 398 | JS | только 10×10 | да |
| `@jortvl/draughts` (форк предыдущего) | 0.4.2 | MPL-2.0 | 2023-03-09 | 3 982 | JS | только 10×10; README: «not yet production-ready» | да |
| `dawikk-draughts` (DawiQ/dawikk-draughts) | 0.2.1 | npm: MIT; **в GitHub-репозитории файла LICENSE нет** | 2025-07-17 | 87 | JS | International, Russian, American, Spanish, Italian, Brazilian, Turkish | да |
| damka (antonmedv/damka, проверял коммит ed824bf) | — (приложение, в npm нет) | MIT («Copyright (c) 2026 Anton Medvedev») | push 2026-09-19; 31★ | — | TS | русские шашки, поддавки, уголки | да (только русские) |
| boardly-russian-checkers-engine (vybolotin-cpu) | ветка main | MIT | 2026-09-08; 0★ | — | JS | русские | да (только русские) |
| `rapid-draughts` (loks0n/rapid-draughts) | 1.0.6 | MIT | 2025-02-05 | 49 299 | TS | **только английские шашки**: в `package.json` экспортируются только `.` и `./english` | нет, не по теме |
| `checkersrules` | 3.7.0 | ISC; репозитория нет | 2022-05-23 | 274 | TS (build) | «validating games of russian draughts» | установлен, **не запускался** |
| `e-champ-draughts` (mkhorin) | 1.4.1 | Apache-2.0 | 2024-01-16 | 78 | JS | 8×8 с опциями backCapture/optionalCapture; модуль платформы e-champ (нужны `areto`, `e-champ`) | установлен, **не запускался** |
| `@ayshrj/checkers.js` | 1.0.3 | MIT | 2025-03-02 | 53 | TS | README не упоминает русские или международные правила | нет |
| vakhtan (maksimKorzh/vakhtan) | — | **лицензии нет** | 2025-12-04 | — | JS | русские; README: генератор ходов «based on Kestog» | нет |
| Зеркала SiDra / Skifi / KestoG (rhalbersma/sidra, /skifi, /kestog) | — | **лицензии нет** | 2016-11-24 | — | C++ / Pascal | русские (движки Игоря Коршунова, Сергея Нефёдова, Кестутиса Гасайтиса — по описаниям репозиториев) | нет |

---

## 3. Методика проверки

### 3.1 Как устроен прогон

- Каждая библиотека установлена в свою папку `lib-<имя>/` (`npm install --ignore-scripts`) и запускалась простым `node`.
- damka: из репозитория взят только `src/engine` (sparse clone), `movegen.ts` и `position.ts` собраны в ESM через `esbuild`.
- `scaladraughts.js` запускался в Node через эмуляцию окружения воркера: `globalThis.addEventListener`/`postMessage` (`tests/sd_harness.js`).
- **Адаптеры** (`tests/adapters.mjs`) переводят ответ каждой библиотеки в канонический вид: `откуда`, `куда`, **множество взятых фигур** в буквенно-цифровой нотации. Два хода с одинаковыми `откуда/куда/взятыми` считаются одним ходом: так же различает ходы FMJD-нотация.
- **Эталон** (`tests/ref.js`, 88 строк) — мой собственный генератор ходов для обоих вариантов. Он нужен, чтобы получить ожидаемые наборы ходов, и сверялся с ручным разбором каждой позиции ниже.
  - У него есть флаг `mustContinueLanding` (строгое прочтение из п. 1.3).
  - Есть флаг `removeImmediately`: имитация ошибки, когда взятые фигуры снимаются сразу. С его помощью видно, отличает ли позиция правило «турецкого удара».
- Перевод номеров полей в нотацию: `num = (N − ряд)·N/2 + ⌊колонка/2⌋ + 1`, где a1 — тёмное поле. Для 10×10 это совпадает с FMJD 2.6: a1 = 46, j10 = 5, b10 = 1.

### 3.2 Синтетические позиции

Все позиции ниже **синтетические**: я построил их сам по тексту правил. Позиции e1 и e2 — сокращённые реконструкции по **тексту** примеров Минспорта 6.1.5.17 (рисунки 4 и 6). Самих рисунков я не видел, поэтому на полной диаграмме могут быть и другие шашки.

Уточнение проверяющего: из текста к рисунку 6 («В ответ белые играют b2:d4:b6:d8:f6:h8») следует, что на b2 стоит белая простая. В сокращённой позиции e2 её нет, поэтому эталон даёт три поля остановки: c3, b2 и a1. На полном рисунке, судя по тексту, остаётся только c3. Как тест генератора ходов e2 корректна, но с официальным примером она совпадает не полностью (исправлено при проверке). То же касается e1: по тексту к рисунку 4 белые отвечают d4:d8, значит, на полном рисунке есть ещё чёрные шашки. Ответ эталона для e1 при этом включает официальный ход a5:e1:g3:e5.

| ID | Что ловит | Русские 8×8 (ход; белые; чёрные) | Ожидается (строго) | Международные 10×10 | Ожидается |
|---|---|---|---|---|---|
| a | (a) простая бьёт назад | белые: d4; чёрные: c3, h8; ход белых | `d4:b2` [c3] | белые: e5 (28); чёрные: d4 (32), j10 (5); FEN `W:W28:B32,5` | `28x37` = e5:c3 [d4] |
| b1 | (b) дальнобойный ход дамки | белые: дамка a1; чёрные: a7 | 7 ходов: a1–b2…h8 | белые: дамка a1 (46); чёрные: a9 (6) | 9 ходов: 46→41…5 (до j10) |
| b2 | (b) взятие дамкой издалека, выбор поля | белые: дамка a1; чёрные: d4, a7 | `a1:e5`, `:f6`, `:g7`, `:h8` [d4] | белые: дамка a1; чёрные: d4, a9 | 6 полей: e5…j10 [d4] |
| c | (c) большинство (10×10) и свобода выбора (8×8) | белые: e3; чёрные: d4, f4, f6 | **2 хода**: `e3:c5` [d4] и `e3:g5:e7` [f4, f6] | те же поля | **1 ход**: e3:g5:e7 (38x18) [f4, f6] |
| d | (d) превращение во время взятия | белые: b6; чёрные: c7, f6, h8 | `b6:d8:g5` и `b6:d8:h4`, оба берут [c7, f6]; итог — **дамка** | белые: b8 (11); чёрные: c9 (7), e9 (8), j10 (5) | только b8:d10:f8 (11x13) [c9, e9]; итог — **простая** (FMJD 4.15) |
| e1 | (e) взятые фигуры блокируют, снимаются в конце | ход чёрных; чёрные: дамка a5; белые: c3, f2, f4, d4 | 6 ходов: a5:e1:g3:{e5, d6, c7, b8} [c3, f2, f4] и a5:d2:{g5, h6} [c3, f4]. Ни один **не берёт d4**: после e5 мешает «мёртвая» c3 | та же позиция на 10×10 | 5 ходов по 3 фигуры (до a9), без d4 |
| e2 | (d)+(e) русский «турецкий» пример с превращением | ход чёрных; чёрные: простая a5; белые: b4, d2, f2, f4, d4 | 3 хода, все берут 5 фигур [b4, d2, d4, f2, f4], итог c3, b2 или a1, шашка становится **дамкой** | — | — |

С ошибкой `removeImmediately` эталон выдаёт для e1 ходы `a5x…{a1, b2, c3}` [c3, d4, f2, f4], то есть взятие d4. Позиция действительно отличает правильную реализацию от ошибочной.

### 3.3 Дифференциальное тестирование (фаззинг)

`tests/fuzz.mjs` генерирует случайные позиции. Они не обязательно достижимы в партии, и это нормально, потому что проверяется генератор ходов:
- от 3 до 14 попыток поставить фигуру на 8×8 и от 3 до 22 на 10×10. Занятые поля и простые на своём поле превращения пропускаются, у каждой стороны остаётся хотя бы одна фигура. В итоге на доске от 2 до 14 фигур (8×8) или от 2 до 22 (10×10);
- дамки с вероятностью 25%, простые не стоят на своём поле превращения;
- случайная очередь хода.

Канонические наборы ходов каждой библиотеки сравниваются с эталоном. Итоговый прогон: 3 сида (1007, 2007, 3007) × 4 000 позиций = **12 000 позиций на вариант**, лог в `tests/fuzz_final.log`.
- 10×10: позиций со взятием 8 369, с многоходовым взятием 4 097.
- 8×8: позиций со взятием 7 471, с многоходовым взятием 1 883.

---

## 4. Результаты

### 4.1 Сводная таблица по проверкам (a)–(f)

PASS — набор ходов совпал с эталоном и тип фигуры после хода верный. Полный вывод — в `tests/run_tests.log`.

| Библиотека | Вариант | (a) назад | (b) дамка: ход / взятие | (c) большинство / выбор | (d) превращение во время взятия | (e) турецкий удар | (f) нумерация / нотация |
|---|---|---|---|---|---|---|---|
| **narabe 1.5.0** | 10×10 | PASS | PASS / PASS | PASS | PASS (итог: простая) | PASS | **FAIL**: нет 1–50, FEN, PDN; имена полей по «го», `J10` вместо i10 |
| **narabe 1.5.0** | 8×8 | PASS | PASS / PASS | PASS (2 хода) | PASS (итог: дамка) | PASS (e1, e2) | частично: имена `A1…H8` (заглавные), 1–32 и FEN нет |
| **scaladraughts.js** | 10×10 | PASS | PASS / PASS | PASS | PASS (FEN после хода `B:W13:B5` — простая) | PASS | PASS: 1–50 (`dests` с 31 на 26/27 … 35 на 30) |
| **scaladraughts.js** | 8×8 | PASS | PASS / PASS | PASS | PASS (FEN после хода `B:WK16:B4` — дамка) | PASS (e1, e2; после e2 FEN `W:W:BK22`) | 1–32 (1 = b8 … 32 = g1; старт `W21–32`, c3-d4 = `22-18`); буквенной нотации на выходе нет, см. 4.4 |
| **draughts.js 0.1.0 (Kato-111)** | 10×10 | PASS | PASS / PASS | PASS | PASS (`{"color":"w","type":"m"}`) | PASS | PASS: старт `W:W31…50:B1…20`, первые ходы `31-26 … 35-30`, дамка 46 доходит до 5 |
| **@jortvl/draughts 0.4.2** | 10×10 | PASS | PASS / PASS | PASS | PASS (после хода `B:W13:B5`, `get(13)` = `"w"` — простая) | PASS | PASS (1–50) |
| **draughts 0.2.1 (shubhendu)** | 10×10 | PASS | **FAIL** / PASS | PASS | PASS | PASS | PASS (1–50) |
| **dawikk-draughts 0.2.1** | 10×10 | PASS | PASS / **FAIL** | PASS | PASS | **FAIL** | FEN-номера верные; поля 10-го ряда в строковом API не разбираются |
| **dawikk-draughts 0.2.1** | 8×8 | PASS | PASS / **FAIL** | **FAIL** | **FAIL** | **FAIL** (e1, e2) | буквенно-цифровая ✓ |
| **damka** (ed824bf) | 8×8 | PASS | PASS / PASS | PASS | PASS (`promotes: true`) | PASS (e1, e2) | буквенно-цифровая ✓ (`W:Wa1,…`) |
| **boardly** | 8×8 | PASS | PASS / PASS | PASS | PASS | **FAIL** (e1, e2: дамка останавливается, хотя бой можно продолжить) | буквенно-цифровая ✓ |

### 4.2 Фактический вывод по ошибкам

**draughts 0.2.1 (shubhendusaurabh), проверка b1: дамка ходит только на одну клетку**
- Белая дамка на 46 (a1), чёрная простая на 6. Получено `got(1): a1-b2`, ожидалось 9 ходов, a1-b2 … a1-j10.
- В открытой позиции `W:WK28:B6` получено `["28-23","28-33","28-32","28-22"]`.
- Причина в коде: ветка короля (`case 'W': case 'B':`) вызывает `directionStrings(position, square, 2)`. Сама функция `directionStrings(tempPosition, square, maxLength = 100)` (строка 1211) собирает строку, пока `i < maxLength`. Значит, при 2 в строку попадают сама дамка и одна клетка за ней, и регулярное выражение `^[BW]0+` видит только один пустой квадрат.
- При этом форк `@jortvl/draughts@0.4.2` с тем же API ходит дамкой правильно. Похоже, это регрессия при «модернизации» 0.2.x.
- На фаззинге: 10 360 из 12 000 совпадений, 1 640 расхождений, и все показанные примеры — про ход дамки без взятия.

**dawikk-draughts 0.2.1** (ошибки видны и в коде, и при исполнении)
- **(c) 8×8:** получено только `e3xe7[f4,f6]`, ожидалось 2 хода. В конфиге варианта `RUSSIAN` (строка 135): `longestCapture: true, // Must make the longest capture sequence`. В README тоже написано: «Russian… Mandatory captures with longest sequence».
- **(d) 8×8:** получено `b6xd8[c7]`, превращения во время взятия нет.
- **(b2)** Список взятых фигур при взятии дамкой приходит битым: `"captures":["\u0000NaN"]`. После выполнения хода `a1→e5` на 8×8 чёрная шашка d4 **осталась на доске** (`W:B5,18:K15`).
- **(e1)** Предлагается ход `{"from":"a5","to":"c3","piece":"b k","type":"multiple_capture","captures":["\u0000NaN", … ×10]}`. После хода доска такая: дамка стоит на c3, где была белая шашка; d4, f4 и f2 остались на месте.
- **(e2)** Получено `a5xe5[b4,d2,f2,f4]`, итог — простая `"b"`. Должно быть 5 взятых фигур и дамка. Похоже, реализация запрещает повторно проходить пустое поле c3, хотя FMJD 4.8 и Минспорт 6.1.5.9 это разрешают. Это моя интерпретация, в коде я её не проверял.
- **(f) 10×10:** `g.moves("b10")` → `[]`, `g.move("b10-a9")` → `false`, хотя `g.moves()` выдаёт `"b10-a9"`. Причина: `_parseSquare` отбрасывает строки длиной больше 2 (`square.length !== 2`).

**boardly, e1/e2 (русские)**
- В e1 получено 7 ходов, в том числе `a5xh4[c3,f2]`: дамка встала на h4, хотя с g3 бой продолжается.
- В e2 получено 7 ходов, в том числе `a5xh4[b4,d2,f2]`, `a5xb8[b4,d2,f2,f4]` и т.п. Строгий эталон допускает только 3 хода по 5 фигур.
- На фаззинге: 11 267 из 12 000 совпадений, 733 расхождения. Все показанные примеры — «лишние» остановки дамки.
- По п. 1.3 (FMJD-64 4.6; Минспорт 6.1.5.5–6.1.5.6) я считаю это **нарушением правил**.

**scaladraughts.js: особенность API, а не правил**
- При `fullCapture: true` поле `destsUci` даёт **неполный список**. Если маршрут взятия проходит через исходное поле или кончается на нём, а также в части позиций с несколькими маршрутами на одно поле, туда попадает обрезанная запись «первый прыжок» вместо полного пути.
- Пример: позиция `B:W5,9,12,16,27,17:B14,K32,K2` даёт `destsUci: ["0213","0213312007","0213312011","0220","0220311306",…]`. Записи `"0213"` и `"0220"` — первые прыжки кругового взятия d8:a5:e1:h4:d8.
- Сам движок такой ход знает: `move` с `uci:"0213312002"` возвращает `W:W5,12:BK2,…`, то есть сняты 4 фигуры, дамка вернулась на d8.
- На 10×10 расхождений через `destsUci` было 55 из 12 000. По проверке на сиде 777: 7 из 13 — маршрут через исходное поле, 6 из 13 — «одно поле назначения, разные взятые фигуры». Вторая классификация эвристическая.
- Пошаговый режим, как в UI lidraughts (прыжок за прыжком через `move`, взятые помечаются в FEN как `G…`/`P…`), дал **12 000 из 12 000** на обоих вариантах.

### 4.3 Дифференциальный фаззинг (12 000 позиций на вариант)

| Библиотека | 10×10 совпало | 8×8 совпало |
|---|---|---|
| narabe 1.5.0 | **12 000 / 12 000** | **12 000 / 12 000** |
| scaladraughts.js, пошагово (`move`) | **12 000 / 12 000** | **12 000 / 12 000** |
| scaladraughts.js, через `destsUci` | 11 945 / 12 000 (особенность API, см. выше) | 11 998 / 12 000 |
| draughts.js 0.1.0 (Kato) | **12 000 / 12 000** | — |
| @jortvl/draughts 0.4.2 | **12 000 / 12 000** | — |
| draughts 0.2.1 (shubhendu) | 10 360 / 12 000 | — |
| damka | — | **12 000 / 12 000** |
| boardly | — | 11 267 / 12 000 |

Независимые реализации (narabe, lidraughts, Kato, jortvl, damka) и мой эталон полностью совпали. Это сильный аргумент в пользу того, что и эталон, и эти библиотеки верны. Оговорка: случайные позиции не проверяют правила ничьей и конца партии, см. «Что не покрыто».

### 4.4 Проверка (f): нумерация и нотация

- **10×10, нумерация 1–50 по FMJD 2.6:**
  - у Kato, jortvl, shubhendu и scaladraughts всё совпадает: старт `W31–50/B1–20`, первые ходы `31-26 … 35-30`, большая диагональ от 46 до 5;
  - у narabe нумерации нет вообще.
- **8×8:** официальная нотация буквенно-цифровая (Минспорт 6.1.6).
  - Lidraughts внутри использует номера 1–32 (схема как у FMJD: 1 = b8, 32 = g1). На странице варианта сказано: «two coordinate systems can be used: Fieldnumbers (1-32, similar to 10X10 International draughts) and Algebraic (a-h, 1-8)… You can choose which coordinate system to use in your preferences» [прочитано: https://lidraughts.org/variant/russian]. Прежняя цитата была пересказом, текст сверен с HTML страницы (исправлено при проверке).
  - В воркере флаг `pdnDump({algebraic:true})` ничего не меняет: выход `1. 22-18 11-15 *`.
  - `pdnRead` вернул `{"error":"Invalid command."}` в обоих случаях: и на буквенной PDN (`[GameType "25"] 1. c3-d4 f6-e5 *`), и на числовой PDN 10×10 (`1. 32-28 19-23 *` с FEN стартовой позиции). Причина: в готовой сборке нет обработчика topic `pdnRead`. Строка `pdnRead` в файле не встречается ни разу. Воркер обрабатывает только `init`, `dests`, `situation`, `move`, `threefoldTest`, `pdnDump`, а на любой другой topic отвечает «Invalid command.» (исправлено при проверке).
  - Вывод: перевод между нотациями придётся делать своим слоем. Это простое табличное отображение.
- **Нумерация 1–32 для русских шашек** в федеральных правилах не определена. Я проверял её только на согласованность с lidraughts.

### 4.5 Размер и упаковка (важно для PWA)

| Что | Размер |
|---|---|
| Kato `dist/index.js` | 33 483 Б (8 854 Б gzip) |
| narabe: минимальный бандл (`createGame`, `movePiece`, `pieceMoves`, `turnChoices`, `isKingAt`; esbuild --minify) | 48 974 Б (15 536 Б gzip); весь `dist` — 1,0 МБ |
| scaladraughts.js | 671 246 Б (159 684 Б gzip) |
| shubhendu `draughts.js` (без минификации) | 46 201 Б |

---

## 5. Сводка по пригодности (правила ≠ готовность к использованию)

| Кандидат | Правила (оба варианта) | Что мешает взять как есть |
|---|---|---|
| narabe 1.5.0 | ✔ | Нет API для произвольной позиции: `placePiece` — это для игр «с фигурами в руке», а в `GameSettings` нет поля стартовой позиции, поэтому позиции я собирал вручную как `{...createGame(), board, kings, toPlay}`. Нет FEN, PDN и 1–50 (PDN — в разделе Roadmap README). Буквы колонок «как в го». Ходы отдаются по одному прыжку: для UI это удобно, а полный ход приходится собирать обходом. 48 игр в одном пакете. Пакет молодой, один автор. Плюс: `turnChoices().narrowedBy` объясняет, почему ходы ограничены (`capture` / `mostCaptured`). Это пригодится для объяснений в уроках. |
| scaladraughts.js | ✔ | Тяжёлый (160 КБ gzip), асинхронный API воркера, Scala.js — фактически «чёрный ящик» для правок. Готовая сборка есть и в MIT-репозитории scaladraughtsjs (исправлено при проверке). Собирать самим (sbt, git-submodule, тулчейн 2023 года; не проверено) нужно только для правок. Неполный `destsUci`, нет буквенной нотации. Не обновлялся с 2023 года. |
| Kato draughts.js | только 10×10 ✔ | Один релиз (0.1.0), 0★. Для 8×8 нужен второй движок. |
| damka | только 8×8 ✔ | Это не библиотека, а приложение: код придётся вендорить из `src/engine` (MIT это разрешает). |

---

## 6. Движки для анализа и ботов

### 6.1 Scan (Фабьен Летузе)

**Лицензия и варианты**
- **GPL-3.0.** В `readme.txt`: «Scan 3.1 Copyright (C) 2015-2019 Fabien Letouzey. This program is distributed under the GNU General Public License version 3». Источник — зеркало исходников Рейна Халберсмы [прочитано: https://github.com/rhalbersma/scan, файлы `readme.txt`, `license.txt`, `protocol.txt`, `scan.ini`].
- **Варианты:** `variant` = «normal», «killer», «bt», «frisian», «losing». Русских шашек нет.
  - В README: «Scan should be very strong in Killer draughts and the "normal" rules are actually only supported as a legacy feature».
  - Протокол декларирует: `param name=variant value=normal type=enum values="normal killer bt frisian losing"`.

**Протоколы**
- Текстовый режим, **DXP** (`scan dxp`) и **Hub v2** (`scan hub`).
- Hub — строковый протокол через stdio, похож на UCI:
  - инициализация: `hub` → `id …`, `param …`, `wait`; затем `set-param`, `init` → `ready`;
  - запуск поиска: `pos pos=<W|B + 50 символов w/b/W/B/e> moves="…"`, `level move-time=…|depth=…|infinite`, `go think|ponder|analyze`;
  - ответы движка: `info depth=… score=… pv="…"` и в конце `done move=32-28 ponder=17-22`.
  - Взятие записывается как `from x to x взятые…`, например `28x19x23`.
- Настройки по умолчанию в `scan.ini`: `tt-size = 24`, `bb-size = 0` (битбазы отключены).

**Сборки WASM / asm.js**
- RoepStoep/scan-wasm, GPL-3.0: «Modified version of Fabien Letouzey's draughts engine Scan 3.1 for lidraughts. Used for client side analysis with WASM / asm.js». Битбазы и eval-файлы в репозиторий не входят [прочитано: README через raw.githubusercontent.com].
- В дереве lidrobile лежат `scan_normal.js` (659 685 Б) + `scan_normal.data` (8 551 540 Б), такие же пары для frisian и losing, а также `res/scan/eval*` по 8,5 МБ. Это примерно **9 МБ на вариант**. Сам WASM-движок я не запускал.

**Обёртки в npm и GitHub**
- `scan3.1.js` (npm 1.1.0): в npm указана MIT, репозиторий TheYoBots/Scan.js отвечает 404. Описание — «JavaScript build of Fabien Letouzey's draughts engine Scan 3.1». Раз это сборка Scan, считаю, что на неё распространяется **GPL-3.0**. Содержимое пакета я не открывал.
- `dawikk-scan` (npm 0.6.5, GPL-3.0, React Native).
- RoepStoep/capacitor-scan (GPL-3.0).
- RoepStoep/cordova-plugin-scan: в карточке репозитория MIT, описание «Cordova interface for the Scan draughts engine». Содержимое не проверял.

### 6.2 Как устроены движки в lidraughts

- **В браузере:** `ui/ceval/src/ctrl.ts` загружает `vendor/scan/scan_<variant>.js` (asm.js) или `.wasm.js`, если поддерживается WebAssembly [прочитано: https://github.com/RoepStoep/lidraughts/blob/master/ui/ceval/src/ctrl.ts].
- Строка 34: `const allowed = prop(opts.variant.key !== 'russian' && opts.variant.key !== 'brazilian');`. Значит, **для русских и бразильских шашек анализ движком в браузере отключён**.
- `scanProtocol.ts` переводит варианты lidraughts в варианты Scan (antidraughts → losing, breakthrough → bt, frisian).
- **На сервере:** RoepStoep/draughtsnet — «Distributed Scan engine analysis for lidraughts.org» (GPL-3.0). Его код я не открывал.
- **Мобильное приложение** lidrobile (GPL-3.0) держит правила в `www/vendor/scaladraughts.js` (Web Worker), а анализ — в WASM-сборках Scan. Обёртка `src/draughts.ts` объявляет `init/dests/situation/move/drop/threefoldTest/pdnDump/pdnRead`, но сама сборка обрабатывает только `init/dests/situation/move/threefoldTest/pdnDump`; `pdnRead` и `drop` она не знает (исправлено при проверке).
- **draughtsground** — компонент доски lidraughts, это только UI без правил. Он виден в дереве lidrobile как `src/draughtsground/*.ts`: `Draughtsground.ts`, `board.ts`, `drag.ts`, `fen.ts` и др. Репозиторий под GPL-3.0. Отдельный репозиторий `roepstoep/draughtsground` через GitHub API вернул 404. Код компонента я не читал.

### 6.3 Kingsrow (Эд Гилберт)

- Источник только один, Wikipedia [прочитано: https://en.wikipedia.org/wiki/KingsRow]:
  - «released by Ed Gilbert in 2000», «available as freeware», «only available as a DLL on Windows», работает с GUI CheckerBoard;
  - есть версии для английских и итальянских шашек и для 10×10 (начата в 2007, 8-фигурная база — 2009);
  - победил на «Unofficial World Championship of Computer Programs in International Draughts 2023».
- О русских шашках статья не пишет.
- Корень сайта автора `edgilbert.org` показывает заглушку хостинга, но страницы Kingsrow открываются (исправлено при проверке):
  - http://edgilbert.org/Checkers/KingsRow.htm: «There are versions for English and Italian 8x8 checkers, and for 10x10 international draughts. The 8x8 versions work with CheckerBoard… All are free downloads». Новость от 11/19/2026 — Kingsrow v1.21. Об исходниках движка там ничего нет, опубликованы только исходники драйверов эндшпильных баз (egdb);
  - http://edgilbert.org/InternationalDraughts/download_links.htm: «Kingsrow International version 1.63 install for 32-bit / 64-bit Windows»;
  - https://edgilbert.org/Checkers/android_install.htm: «Kingsrow only runs on the Windows OS».
- **Вывод:** Kingsrow работает только под Windows (8×8 — DLL к CheckerBoard, 10×10 — отдельная Windows-программа). Об исходниках движка сведений нет, опубликованы только драйверы egdb (исправлено при проверке). Встроить в PWA или WebView нельзя, лицензионных условий для встраивания я не нашёл.

### 6.4 Движки для русских шашек

- **damka** (antonmedv, MIT, TS) [прочитано: README, RULES.md, LICENSE, `src/engine/*` из https://github.com/antonmedv/damka]:
  - README: «Alpha-beta search with iterative deepening, transposition table, and capture search, running in a Web Worker», «Endgame tables for every position with at most five pieces, 10 MB in all»;
  - генератор ходов прошёл все проверки (раздел 4);
  - силу игры движка я **не измерял**.
- **boardly-russian-checkers-engine** (MIT, JS, 387 строк в `src/index.js`): поиск альфа-бета, используется в Telegram-боте `boardlys_bot` (по README). Нарушает правило продолжения взятия дамкой (раздел 4.2), без исправления брать нельзя.
- **vakhtan** (maksimKorzh): JS, «Russian draughts engine with GUI», генератор ходов «based on Kestog». **Лицензии нет** (по умолчанию все права у автора).
- **KestoG / SiDra / Skifi:**
  - зеркала исходников без лицензии (rhalbersma, 2016);
  - kestutisgasaitis-hash/Russian-checkers-engine (создан 2026-12-10) — только бинарники `KestoG_smp.dll` и `KestoG_smp_64.dll` «for CheckerBoard».
  - Использовать в продукте нельзя.
- **«Тундра»:**
  - Есть только комментарии на Хабре от пользователя sancoder, который называет себя соавтором. [прочитано: https://habr.com/en/articles/710990/comments] — через WebFetch, то есть в пересказе, а не напрямую.
  - Что там сказано: «Тундра — программа для игры и анализа шашечных позиций (и партий)»; последняя версия 2.4.6, февраль 2006.
  - Фраза о том, что профессиональная версия продавалась примерно до 2009 года, взята из пересказа поисковой выдачи WebSearch. При загрузке страницы через WebFetch я её не видел.
  - Открытость исходников не подтверждена. Для нас это не вариант.
- Итог: открытого сильного движка для русских шашек с понятной лицензией, сравнимого со Scan, **не найдено**. Лучший кандидат — движок damka (MIT) или свой поиск на нашем ядре правил.

---

## 7. Вывод и рекомендация

### 7.1 Правильная библиотека для обоих вариантов есть

Это narabe 1.5.0 и scaladraughts.js (lidraughts). Обе прошли все проверки (a)–(e) и совпали с эталоном на 12 000 позициях каждого варианта.

**Но ни одна не подходит «как есть»** для академии с задачами. Задачам нужны:
- загрузка произвольной позиции, то есть FEN;
- нумерация 1–50 и буквенная нотация 8×8;
- пошаговый ввод взятия на телефоне;
- предсказуемая поддержка библиотеки.

У narabe нет setup/FEN и нотации, а пакет слишком молодой. У scaladraughts — вес, правки только через сборку Scala.js и застой с 2023 года. Готовая сборка при этом лежит и в MIT-репозитории (исправлено при проверке).

### 7.2 Рекомендую: своё ядро правил на TypeScript + набор тестов

**Объём** (оценка опирается на замеры кода):

| Часть | Строк |
|---|---|
| Генерация ходов для обоих вариантов: строгая остановка дамки, превращение во время взятия для 8×8, большинство для 10×10, «мёртвые» фигуры блокируют | 250–400 |
| Нотация (1–50, 1–32, a1–h8), FEN в формате PDN, PDN (чтение и запись в обеих нотациях) | 300–400 |
| Пошаговый API ввода с «призраками» взятых фигур и объяснением ограничения («обязательно бить», «правило большинства») | 100–150 |
| Конец партии и ничьи: FMJD статья 6 (повтор, 25 ходов, окончания) и правила Минспорта 6.1.8 (15 ходов, «большая дорога» и т.д.) | 200–300 |
| **Итого код** | **~0,9–1,3 тыс.** |
| Тесты | 1,0–1,5 тыс. |

Опорные замеры (`wc -l`):
- мой эталон `ref.js` — 88 плотных строк, только генерация ходов для обоих вариантов;
- narabe `checkers.ts` + `checkersCaptures.ts` + `checkersDraws.ts` — 733 строки, из них около 456 без комментариев (правила и ничьи);
- damka `movegen.ts` 360 + `position.ts` 110 + `bitboard.ts` 197;
- Kato `dist/index.js` (вся библиотека 10×10 с FEN, PDN и ничьими) — 1 047 строк.

**Набор тестов:**
1. позиции a–e2 из этого отчёта;
2. «золотые» позиции по тексту официальных примеров (FMJD Annex 1; Минспорт 6.1.5.17 — с оговоркой, что рисунков у нас нет);
3. дифференциальный фаззинг в CI против оракулов-devDependencies: narabe (оба варианта), Kato draughts.js (10×10), damka `movegen` (8×8). Все три под MIT, оракулы в продукт не попадают;
4. perft-счётчики, сверенные между оракулами.

Начать можно с нуля или вынести за основу модули `checkers*.ts` из narabe с сохранением уведомления MIT. Главная ценность — тестовый набор и оракулы.

### 7.3 Запасной вариант (прототип за 1–2 дня)

- narabe 1.5.0, завендорить и закрепить версию, за нашим фасадом `RulesEngine`.
- Позиции собирать так же, как в моём адаптере (`tests/adapters.mjs`, функция `nbState`, примерно 15 строк): `{...createGame({variant, size}), board, kings, toPlay, moves: [], chainAt: null}`.
- Поверх добавить свою нотацию.
- Риск: это не публичный контракт, и внутренние инварианты (кэш `WeakMap`, вывод `takenInChain` из истории `moves`) могут измениться между версиями.

### 7.4 Движки и боты

- **10×10:**
  - для анализа и сильного бота — Scan (WASM-сборка lidraughts или серверный процесс по Hub). **GPL-3.0** — это решение для владельца продукта, см. вопросы;
  - для слабых уровней и подсказок в уроках хватит своего альфа-бета поиска на нашем ядре.
- **8×8:**
  - Scan не подходит.
  - Основа — движок damka (MIT): поиск в воркере плюс таблицы эндшпиля до 5 фигур (10 МБ). Силу игры нужно измерить отдельно.
  - Либо свой поиск.
- **Kingsrow** исключён: работает только под Windows (исправлено при проверке: для 10×10 это не DLL, а отдельная программа), условия встраивания неизвестны.

---

## 8. Источники

Разрешены только две метки: «[прочитано: URL]» (открыто в этой сессии) и «[известно, не открывал]». Уточнения пишу после метки.

### Правила
- FMJD, Annex 1 «Official FMJD rules for international draughts» [прочитано: https://www.fmjd.org/docs/Annex_1.pdf] — PDF через curl + pdftotext.
- FMJD Annexes 2024 (ссылка из поиска: https://fmjd.org/downloads/FMJD_Annexes_2024.pdf) [известно, не открывал] — по ссылке пришла HTML-страница «Page Not Found».
- Правила вида спорта «шашки», приказ Минспорта России от 17.03.2022 № 201, раздел 6.1 «Русские шашки» [прочитано: https://legalacts.ru/doc/pravila-vida-sporta-shashki-utv-prikazom-minsporta-rossii-ot_1/] — действует ли эта редакция сейчас, не проверено.
- FMJD-64 «Rules of the game» [прочитано: https://fmjd64.org/rules-of-the-game/].
- lidraughts, страница варианта Russian [прочитано: https://lidraughts.org/variant/russian] — через WebFetch, в пересказе.

### Библиотеки (метаданные npm/GitHub; сами пакеты установлены и запущены локально)
- narabe [прочитано: https://registry.npmjs.org/@johnmorrisdotca/narabe] — пакет 1.5.0: README, `src/`, LICENSE; [прочитано: https://api.github.com/repos/johnmorrisdotca/narabe] — метаданные.
- scaladraughts.js:
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/scaladraughtsjs/master/README.md]
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/scaladraughtsjs/master/LICENSE]
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/scaladraughts/master/LICENSE]
  - [прочитано: https://api.github.com/repos/RoepStoep/scaladraughts] — плюс дерево `src/main/scala/variant` через git/trees
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/lidrobile/master/src/draughts.ts]
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/lidrobile/master/www/vendor/scaladraughts.js] — эту сборку и запускал
  - [прочитано при проверке: https://github.com/RoepStoep/scaladraughtsjs/blob/d5c705ccef5c0dadf66838d5708fb9b11c936c62/scaladraughts.js] — тот же файл в MIT-репозитории: размер 671 246 Б, git-blob `8ab9e81fb751439e598023b6299e5949be84370d` совпадает с копией в lidrobile (исправлено при проверке)
- draughts.js (Kato-111) [прочитано: https://registry.npmjs.org/draughts.js] — пакет 0.1.0: README, `index.d.ts`, LICENSE; [прочитано: https://api.github.com/repos/Kato-111/draughts.js].
- draughts (shubhendusaurabh) [прочитано: https://registry.npmjs.org/draughts] — пакет 0.2.1: `draughts.js`, LICENSE; [прочитано: https://api.github.com/repos/shubhendusaurabh/draughts.js].
- @jortvl/draughts [прочитано: https://registry.npmjs.org/@jortvl/draughts] — пакет 0.4.2, README.
- dawikk-draughts [прочитано: https://registry.npmjs.org/dawikk-draughts] — пакет 0.2.1: README, `draughts.js`; [прочитано: https://api.github.com/repos/DawiQ/dawikk-draughts/contents] — LICENSE в списке файлов нет.
- damka:
  - [прочитано: https://raw.githubusercontent.com/antonmedv/damka/master/RULES.md]
  - [прочитано: https://raw.githubusercontent.com/antonmedv/damka/master/LICENSE]
  - [прочитано: https://github.com/antonmedv/damka] — sparse clone `src/engine`, коммит ed824bf; README через GitHub API
- boardly:
  - [прочитано: https://raw.githubusercontent.com/vybolotin-cpu/boardly-russian-checkers-engine/main/src/index.js]
  - [прочитано: https://api.github.com/repos/vybolotin-cpu/boardly-russian-checkers-engine/readme]
  - `index.d.ts` и LICENSE тоже читал
- rapid-draughts [прочитано: https://registry.npmjs.org/rapid-draughts] — `package.json` (exports) установленного пакета.
- checkersrules, e-champ-draughts, @ayshrj/checkers.js:
  - [прочитано: https://registry.npmjs.org/checkersrules]
  - [прочитано: https://registry.npmjs.org/e-champ-draughts]
  - [прочитано: https://registry.npmjs.org/@ayshrj/checkers.js]
  - только структура и README, ни один не запускался
- Загрузки за месяц [прочитано: https://api.npmjs.org/downloads/point/last-month/rapid-draughts] — и так же для остальных пакетов.

### Движки
- Scan 3.1:
  - [прочитано: https://raw.githubusercontent.com/rhalbersma/scan/master/readme.txt]
  - [прочитано: https://raw.githubusercontent.com/rhalbersma/scan/master/protocol.txt]
  - [прочитано: https://raw.githubusercontent.com/rhalbersma/scan/master/scan.ini]
  - license.txt — GPL-3.0
- scan-wasm [прочитано: https://raw.githubusercontent.com/RoepStoep/scan-wasm/master/README.md]. RoepStoep/scan и RoepStoep/scan-3.1 [прочитано: https://api.github.com/repos/RoepStoep/scan-3.1] — метаданные и дерево файлов.
- lidraughts ceval:
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/lidraughts/master/ui/ceval/src/ctrl.ts]
  - [прочитано: https://raw.githubusercontent.com/RoepStoep/lidraughts/master/ui/ceval/src/scanProtocol.ts]
  - pool.ts тоже читал
- draughtsnet, capacitor-scan, cordova-plugin-scan [прочитано: https://api.github.com/users/RoepStoep/repos] — только описания и лицензии из списка репозиториев, код не открывал.
- draughtsground (отдельный репозиторий) [известно, не открывал] — `roepstoep/draughtsground` → 404. Файлы в дереве lidrobile [прочитано: https://api.github.com/repos/RoepStoep/lidrobile/git/trees/master?recursive=1].
- KingsRow [прочитано: https://en.wikipedia.org/wiki/KingsRow]. Корень сайта автора [прочитано: http://edgilbert.org/] — заглушка хостинга. Подстраницы [прочитано при проверке: http://edgilbert.org/Checkers/KingsRow.htm, http://edgilbert.org/InternationalDraughts/download_links.htm, https://edgilbert.org/Checkers/android_install.htm] открываются (исправлено при проверке).
- vakhtan [прочитано: https://api.github.com/repos/maksimKorzh/vakhtan/readme].
- Russian-checkers-engine (DLL KestoG) [прочитано: https://api.github.com/repos/kestutisgasaitis-hash/Russian-checkers-engine/readme].
- Зеркала sidra, skifi, kestog [прочитано: https://api.github.com/repos/rhalbersma/kestog] — и аналогично sidra/skifi: метаданные и списки файлов.
- «Тундра» [прочитано: https://habr.com/en/articles/710990/comments] — через WebFetch, в пересказе.
- `scan3.1.js`, `dawikk-scan` [прочитано: https://registry.npmjs.org/scan3.1.js] и [прочитано: https://registry.npmjs.org/dawikk-scan] — только метаданные.
- TheYoBots/Scan.js [известно, не открывал] — GitHub API вернул 404.
- Mil1n/Checkers, Xenira/Shashki, DieterJag/JSDraughts, mironov-nikita/checkers-engine, go-0dboy/russian_draughts_engine_rust [известно, не открывал] — видел только в выдаче `gh search repos`.

---

## Приложение A. Как воспроизвести прогон и сжатый лог

Папка скретча временная и может пропасть. Ниже — команды и строки PASS/FAIL из `run_tests.log`, плюс итоги `fuzz_final.log`.

```
cd /private/tmp/claude-501/s/245114218064/scratchpad/chess-research/draughts-libs/tests
node run_ref.js          # ожидаемые наборы ходов по эталону ref.js
node run_tests.mjs       # проверки a–e2 по всем библиотекам
node fuzz.mjs international 1007 4000 ; node fuzz.mjs russian 1007 4000   # сиды 1007, 2007, 3007
node fuzz_circ.mjs       # классификация расхождений destsUci у scaladraughts
```

Сжатый `run_tests.log`: проверка, вариант, итог.
```
Kato draughts.js 0.1.0  10x10: a PASS, b1 PASS, b2 PASS, c PASS, d PASS (type m), e1 PASS
shubhendu draughts 0.2.1 10x10: a PASS, b1 FAIL (got 1: a1-b2), b2 PASS, c PASS, d PASS, e1 PASS
dawikk-draughts 0.2.1  8x8: a PASS, b1 PASS, b2 FAIL (captures "\u0000NaN"), c FAIL (1 ход), d FAIL (b6xd8[c7]), e1 FAIL (a5x{a1,b2,c3}), e2 FAIL (a5xe5, man)
dawikk-draughts 0.2.1 10x10: a PASS, b1 PASS, b2 FAIL, c PASS, d PASS, e1 FAIL
narabe 1.5.0            8x8 и 10x10: все 13 PASS (d 8x8 -> king:true; d 10x10 -> king:false; e2 -> king:true)
scaladraughts.js        8x8 и 10x10: все 13 PASS (d 8x8 -> FEN B:WK16:B4; d 10x10 -> B:W13:B5; e2 -> W:W:BK22)
@jortvl/draughts 0.4.2  10x10: все 6 PASS (d -> get(13) = "w")
damka ed824bf           8x8: все 7 PASS (d, e2 -> promotes:true)
boardly                 8x8: a, b1, b2, c, d PASS; e1 FAIL (7 ходов вкл. a5xh4[c3,f2]); e2 FAIL (7 ходов вкл. a5xh4[b4,d2,f2])
```

Итоги `fuzz_final.log` (3 × 4 000 позиций на вариант):
```
10x10: Kato 12000/12000; narabe 12000/12000; scaladraughts stepwise 12000/12000; scaladraughts destsUci 11945/12000;
       @jortvl 12000/12000; shubhendu 10360/12000
8x8:   narabe 12000/12000; scaladraughts stepwise 12000/12000; scaladraughts destsUci 11998/12000;
       damka 12000/12000; boardly 11267/12000
```

## Что не покрыто

- **Правила ничьей и конца партии** (FMJD ст. 6; Минспорт 6.1.8: 15 ходов, «большая дорога», троекратное повторение) **не проверялись** ни в одной библиотеке. Фаззинг проверял только генерацию ходов.
- **PDN и FEN** проверены лишь поверхностно. `pdnRead` в scaladraughts вернул «Invalid command.» и на буквенной, и на числовой PDN: в сборке нет обработчика этого topic (исправлено при проверке). Флаг `algebraic` у `pdnDump` ни на что не повлиял. PDN-ввод и вывод у Kato не тестировал, у narabe его нет.
- **Сборка scaladraughts.js из исходников** (sbt, Scala.js 2023, submodule) не выполнялась. Проверенный файл взят из GPL-репозитория lidrobile, но тот же файл (тот же git-blob) лежит в корне MIT-репозитория scaladraughtsjs (исправлено при проверке).
- **Scan WASM/asm.js не запускался.** Размер (около 9 МБ JS + данных на вариант по дереву lidrobile), скорость на телефоне и работу Hub внутри воркера я не проверял.
- **Сила игры движков** (damka, boardly, Scan) не измерялась.
- **Какая редакция правил Минспорта действует** на сегодня — не проверено. Изучена версия от 17.03.2022 № 201.
- Рисунки 4–6 из Минспорта 6.1.5.17 я не видел. Позиции e1 и e2 восстановлены по тексту и являются **синтетическими**.
- **Строгое правило остановки дамки** в русских шашках не записано в правилах буквально. Я вывел его из формулировок «обязана перенести / obliged to pass over» и из того, как сходятся независимые реализации.
- **Нумерация 1–32 для русских шашек** не имеет федерального источника, официальная нотация буквенная. Я проверил только согласованность с lidraughts.
- `checkersrules` и `e-champ-draughts` установлены, но **не запускались**. `@ayshrj/checkers.js`, vakhtan и draughtsnet не тестировались.
- Не открывались найденные поиском JS/TS-реализации русских шашек: Mil1n/Checkers, Xenira/Shashki, DieterJag/JSDraughts. Также не открывались mironov-nikita/checkers-engine (Python) и go-0dboy/russian_draughts_engine_rust (Rust).
- Код draughtsground (компонент доски lidraughts) не читался; отдельный репозиторий вернул 404.
- **Скрипты и логи лежат во временной папке скретча.** Сжатая версия — в Приложении A.
- Не проверены другие варианты (бразильские, фризские, поддавки), которые есть в scaladraughts и narabe.
- Лицензионные выводы (GPL-3.0 Scan в PWA; использование сборки из GPL-репозитория) — это не юридическое заключение.
- Kingsrow описан по Wikipedia и по страницам сайта автора. Корень сайта — заглушка, но подстраницы Kingsrow открываются: «All are free downloads», «Kingsrow only runs on the Windows OS» (исправлено при проверке). Лицензионных условий для встраивания там нет.

## Проверка

Проверено 2026-12-11. Первоисточники открыты заново: PDF скачан через curl, страницы прочитаны через curl, метаданные взяты из GitHub API и npm. Тесты библиотек — мои собственные скрипты, скрипты исследователя не использовались: свой эталонный генератор ходов `myref.mjs`, свои адаптеры, 15 своих синтетических позиций (8 для 8×8, 7 для 10×10), свой фаззинг. Всё лежит в `/private/tmp/claude-501/s/245114218064/scratchpad/chess-research/verify-draughts/tests/`, логи там же: `run_all.log` и `fuzz_12000.log`. Папка временная.

Итог фаззинга: сиды 11, 22, 33 × 4 000 = 12 000 случайных позиций на вариант. Эталон, narabe, scaladraughts (пошагово через `move`) и damka/Kato совпали попарно во всех позициях.
- 8×8: позиций со взятием — 7 656, с многоходовым — 2 443; в 1 028 позициях строгое и нестрогое прочтение остановки дамки дают разные наборы ходов, и все три библиотеки идут по строгому.
- 10×10: позиций со взятием — 9 172, с многоходовым — 4 674.

Цифры исследователя («13 проверок», «7 проверок», его 12 000 позиций против его `ref.js`) воспроизвести один в один нельзя. Подтверждён сам вывод о корректности, на других позициях и других сидах.

| id | вердикт | доказательство |
|---|---|---|
| c1 | подтверждено | https://www.fmjd.org/docs/Annex_1.pdf: ст. 2.6 (PDF с. 1, печатная с. 9: «numbered from 1 to 50… starting at the first square of the upper row»), 4.11, 4.13 («A king, like a man, counts as one piece»), 4.15 (все три на PDF с. 4, печатная с. 12) — дословно |
| c2 | подтверждено | https://legalacts.ru/doc/pravila-vida-sporta-shashki-utv-prikazom-minsporta-rossii-ot_1/ (приказ от 17.03.2022 N 201): пп. 6.1.5.12, 6.1.5.14 («вне зависимости от количества или качества»), 6.1.5.15 («на правах дамки»), 6.1.6.1–6.1.6.2 (буквы a–h, цифры 1–8). Пп. 6.1.5.1–6.1.5.16 прочитаны целиком: прямого правила «встать на поле продолжения» там нет |
| c3 | подтверждено (цитата); «строгое прочтение» — интерпретация | https://fmjd64.org/rules-of-the-game/, ст. 4.6 — дословно «he is obliged to pass over that second piece, if needed turning a corner towards the piece that can be taken». Строгое правило из текста прямо не следует. Его явно формулируют damka (`RULES.md`:50) и narabe (`src/rules/checkersCaptures.ts`:162–164), а lidraughts ему следует по исполнению (1 028 различающих позиций в моём фаззинге) |
| c4 | подтверждено | npm `@johnmorrisdotca/narabe@1.5.0`: `LICENSE` (MIT, «Copyright (c) 2026 John Morris»); `dist/constants.js`:700–705 (`captureChoice: CAPTURE_CHOICES.free`, `crownMidCapture: CROWN_MID_CAPTURE.continues`); `README.md`:803–813 (Roadmap: «PDN for draughts»). Функций FEN, PDN и setup в публичном API нет. `test-support.js`, доступный через экспорт `./*`, умеет только `fromDiagram` без дамок. Через тот же `./*` доступны низкоуровневые `checkersCaptures(board, kings, size, …)` и `checkersSteps(board, …)` из `dist/rules/checkers.d.ts`:63–65: они принимают «сырую» доску, но это не setup, не FEN и не PDN. В `dist/notation.d.ts` только буквы колонок и номера рядов (`columnLetter`, `rowNumber`, `pointName`), нумерации 1–50 нет. Мой прогон: 15/15 синтетических, 12 000/12 000 на каждый вариант |
| c5 | подтверждено | https://github.com/RoepStoep/scaladraughtsjs/blob/d5c705ccef5c0dadf66838d5708fb9b11c936c62/LICENSE (MIT, «Copyright (c) 2016 Vincent Velociter»); README.md:8 («currently used in production in lidraughts.org mobile application»). Мой прогон пошагово через `move`: 15/15, 12 000/12 000 в `standard` и `russian` |
| c6 | опровергнуто (частично) | Размер верен: 671 246 Б, gzip 159 684 Б. В `build/` действительно только `.gitignore`. Но тот же файл (blob `8ab9e81fb751…`) лежит в корне MIT-репозитория: https://github.com/RoepStoep/scaladraughtsjs/blob/d5c705ccef5c0dadf66838d5708fb9b11c936c62/scaladraughts.js. Список из 7 topics — это обёртка lidrobile `src/draughts.ts`:139–168 (там есть ещё `drop`). Сама сборка обрабатывает 6 topics, строка `pdnRead` в ней не встречается (`grep -c` = 0), на `pdnRead` воркер отвечает «Invalid command.» |
| c7 | подтверждено | npm `draughts.js@0.1.0`: `LICENSE` (MIT), `README.md`:3–8 («follows the official rules of international draughts in FMJD Annex 1»). Мой прогон: 7/7 синтетических 10×10, 12 000/12 000 |
| c8 | подтверждено | npm `draughts@0.2.1`, `draughts.js`:861 (`directionStrings(position, square, 2)` в ветке `case 'W': case 'B':`), :1211 (`maxLength = 100`). Мой прогон: `W:WK46:B6` → 1 ход `46-41`, `W:WK28:B6` → 4 хода. `@jortvl/draughts@0.4.2` (`src/draughts.cjs`:775 — без ограничения длины) → 9 и 16 ходов |
| c9 | подтверждено | npm `dawikk-draughts@0.2.1`, `draughts.js`:135 (`RUSSIAN … longestCapture: true`), `README.md`:78 («Mandatory captures with longest sequence» в разделе Russian). Мой прогон: `W:W29:B5,18:K29` (дамка a1, чёрные d4, a7) → ходы с `captures:["\u0000NaN"]`; после `a1→e5` шашка d4 осталась на доске |
| c10 | подтверждено | https://github.com/rhalbersma/scan/blob/7aae17e7b7bfc47744601afb1ee7655e18983ce5/readme.txt: строки 2–3 (GPL v3), 25 («scan dxp»), 42 («scan hub», protocol.txt), 50–52 (normal, killer, bt, frisian, losing); `protocol.txt`:32 (`values="normal killer bt frisian losing"`); `license.txt` — GPL v3. Слова «Russian» нет |
| c11 | подтверждено | https://github.com/RoepStoep/lidraughts/blob/c7feaf1810c34f44f9b5f2b719a4aa795f9c7618/ui/ceval/src/ctrl.ts#L34 (`const allowed = prop(opts.variant.key !== 'russian' && opts.variant.key !== 'brazilian');`), L42–46 (`vendor/scan/scan` + `_<variant>.js` / `.wasm.js`) |
| c12 | подтверждено | https://github.com/RoepStoep/scan-wasm (README: «Modified version of Fabien Letouzey's draughts engine Scan 3.1 for lidraughts», «Used for client side analysis with WASM / asm.js»); `gh api repos/RoepStoep/scan-wasm/license` → GPL-3.0 |
| c13 | подтверждено | https://github.com/antonmedv/damka/blob/ed824bfbff291ae35d328a0b95a9a98236135ca4/RULES.md (строка 50: «it may not stop on a square from which no capture is possible while another landing square offers one»); LICENSE — MIT. Мой прогон `generateDetailed`: 8/8 синтетических, 12 000/12 000 |
| c14 | подтверждено | https://en.wikipedia.org/wiki/KingsRow (wikitext): «released by Ed Gilbert in 2000», «only available as a DLL on Windows» (о движке для CheckerBoard), «available as freeware», «A 10x10 version… was started in 2007»; об исходниках и русских шашках ничего. Вывод отчёта «сайт автора недоступен» неверен и исправлен в тексте: http://edgilbert.org/Checkers/KingsRow.htm, https://edgilbert.org/Checkers/android_install.htm («Kingsrow only runs on the Windows OS») |
| c15 | подтверждено | https://lidraughts.org/variant/russian («Fieldnumbers (1-32…) and Algebraic (a-h, 1-8)… choose… in your preferences»). В `scaladraughts.js` есть строка `"W:W21,22,…,32:B1,2,…,12"`; `init` для `russian` вернул FEN `W:W21,…,32:B1,…,12:H0:F1` |

Прочие замечания по отчёту:
- Признаков выдуманных источников не нашёл. Выборочно сверены цитаты из README Scan, scan-wasm, damka и @jortvl/draughts, из комментария narabe в `checkersCaptures.ts`, номера строк dawikk (135, `_parseSquare`:1458) и shubhendu (861, 1211), размеры файлов Scan в дереве lidrobile (`scan_normal.js` 659 685 Б, `scan_normal.data` 8 551 540 Б): всё совпадает.
- Цитата со страницы lidraughts в п. 4.4 была пересказом в кавычках. Заменена дословной.
- Позиция e2 восстановлена без белой простой b2, которая по тексту Минспорта есть на рисунке 6. Отмечено в п. 3.2.
- Раздел «Что не покрыто» в отчёте есть. Метки [прочитано] и [известно, не открывал] стоят у всех источников.
