# damka — завендоренный генератор ходов (оракул для русских шашек 8×8)

- Источник: https://github.com/antonmedv/damka, коммит `ed824bfbff291ae35d328a0b95a9a98236135ca4`
  (2026-09-19, «chore: remove rrweb») — тот же, что проверялся в `research/05-draughts-rules-libs.md` §2, §4.
- Лицензия: MIT, © 2026 Anton Medvedev — файл `LICENSE` рядом, скопирован из репозитория без изменений.
- В npm этого пакета нет: имя `damka` в реестре занято посторонним пакетом («server monitor», 2013).
- Скопированы без изменений (`git show <commit>:<путь>`), структура папок сохранена, чтобы работал импорт `../game/types.ts`:
  - `src/engine/movegen.ts`, `src/engine/position.ts`, `src/engine/bitboard.ts`, `src/engine/move.ts`
  - `src/game/types.ts` (нужен только тип `Move`)
  - `RULES.md` — правила, которые реализует damka (в т.ч. строгая остановка дамки, строка 50).
- Используется только в тестах (`tests/oracle/damka.ts`), в приложение не попадает.
- Тесты damka (`*.test.ts`) не копировались намеренно: их подхватил бы `vitest`.
