/** Типы прогресса (веха M3): попытки, карточки реванша, рейтинг. Контракт: src/puzzles/CONTRACT.md. */
import type { Card } from 'ts-fsrs';
import type { GameId } from '../puzzles/types';

/** Локальный день 'YYYY-MM-DD' (по часам устройства с учётом служебного сдвига). */
export type DayKey = string;

/**
 * Итог задачи:
 * - clean — решена без подсказок и без неверных ходов (FSRS Good, «с первого раза»);
 * - hinted — решена, но открыта подсказка 1 или 2 уровня (FSRS Hard);
 * - failed — был неверный ход или открыто решение (FSRS Again, задача уходит в реванш).
 */
export type Outcome = 'clean' | 'hinted' | 'failed';

/** Где решалась задача. `exam` — экзамен этапа (веха M6): без подсказок, ошибка уходит в реванш. */
export type AttemptContext = 'daily' | 'revanche' | 'exam';

export type HintLevel = 0 | 1 | 2 | 3;

export interface Attempt {
  readonly id?: number;
  readonly game: GameId;
  readonly puzzleId: string;
  readonly context: AttemptContext;
  readonly day: DayKey;
  /** ms с эпохи (сдвинутые служебными часами). */
  readonly at: number;
  readonly durationMs: number;
  readonly outcome: Outcome;
  readonly hintLevel: HintLevel;
  /** Попытка изменила рейтинг (только первая попытка задачи вне реванша). */
  readonly rated: boolean;
}

/** Карточка FSRS в виде, пригодном для IndexedDB и JSON (даты — ms). */
export interface StoredFsrsCard {
  readonly due: number;
  readonly stability: number;
  readonly difficulty: number;
  readonly elapsed_days: number;
  readonly scheduled_days: number;
  readonly learning_steps: number;
  readonly reps: number;
  readonly lapses: number;
  readonly state: Card['state'];
  readonly last_review: number | null;
}

/** Карточка реванша: одна на задачу, в которой ошиблись. */
export interface ReviewCard {
  /** `${game}:${originPuzzleId}` */
  readonly id: string;
  readonly game: GameId;
  readonly motif: string;
  readonly originPuzzleId: string;
  /** Рейтинг исходной задачи — по нему подбираются «сёстры». */
  readonly ratingAnchor: number;
  readonly fsrs: StoredFsrsCard;
  /** Дни подряд идущих успехов в реванше (сбрасывается при ошибке). Отыграно — два разных дня. */
  readonly successDays: readonly DayKey[];
  readonly status: 'active' | 'cleared';
  readonly createdDay: DayKey;
  readonly history: readonly { readonly day: DayKey; readonly puzzleId: string; readonly outcome: Outcome }[];
}

/** Glicko-2: rating / RD / volatility в шкале Glicko (1500 / 350 / 0.06 на старте). */
export interface Rating {
  readonly rating: number;
  readonly rd: number;
  readonly vol: number;
}

/**
 * Последняя попытка экзамена этапа (веха M6). Сданный экзамен больше не перезаписывается.
 * `passed` считается в момент записи: смена порога не меняет старые итоги.
 */
export interface ExamRecord {
  readonly day: DayKey;
  /** ms с эпохи (сдвинутые служебными часами). */
  readonly at: number;
  readonly score: number;
  readonly size: number;
  readonly passed: boolean;
}

/** С чего начинать игру: с правил или правила уже знакомы (тогда «Сегодня» предложит экзамен этапа 0). */
export type StartLevel = 'new' | 'rules';

/** Выбор при первом запуске (веха M6, онбординг). */
export interface Profile {
  /** Игры по порядку выбора, хотя бы одна. */
  readonly games: readonly GameId[];
  readonly levels: Readonly<Partial<Record<GameId, StartLevel>>>;
  /** Цель недели: учебных дней из 7. */
  readonly weekGoal: number;
  /** ms с эпохи. */
  readonly at: number;
}

/** Файл экспорта прогресса. */
export interface ProgressFile {
  readonly format: 'chess-academy-progress';
  readonly version: 1;
  readonly exportedAt: number;
  readonly attempts: readonly Attempt[];
  readonly cards: readonly ReviewCard[];
  readonly ratings: Partial<Record<GameId, Rating>>;
  readonly points: number;
  /** Пройденные уроки: id урока → когда пройден (ms). В файлах до вехи M5 поля нет. */
  readonly lessons?: Readonly<Record<string, number>>;
  /** Экзамены: id экзамена («chess.c1.s0») → последняя попытка. В файлах до вехи M6 поля нет. */
  readonly exams?: Readonly<Record<string, ExamRecord>>;
  /** Выбор при первом запуске. В файлах до онбординга (M6) поля нет. */
  readonly profile?: Profile;
}
