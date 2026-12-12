/** Типы контента (веха M4): темы, уроки, источники, журнал происхождения, отчёт проверки. Схема — research/PLAN.md §3. */
import type { GameId } from '../puzzles/types';

export type ValidationStatus = 'pending' | 'passed' | 'failed' | 'unverifiable';

export type CheckId = 'V1-schema' | 'V2-legal' | 'V3-solution' | 'V4-claims' | 'V5-license';

export interface CheckResult {
  readonly id: CheckId;
  readonly result: 'pass' | 'fail' | 'unverifiable' | 'skip';
  /** Чем проверено: 'chess.js@1.4.0', 'stockfish 19, depth 22', 'draughts-search, 7 полуходов'. */
  readonly by?: string;
  /** Причина по-русски — показывается на странице «Отчёт проверки». */
  readonly note?: string;
}

/** Позиция: шахматы — FEN; шашки — FEN ядра (PDN). */
export interface BoardPosition {
  readonly format: 'fen' | 'pdn-fen';
  readonly value: string;
}

/**
 * Утверждение урока, которое валидатор проверяет движком при лучшей защите (PLAN §3.3, V4).
 * - mate: сторона, чей ход, ставит мат не позже чем в `moves` ходов при любой защите;
 * - only-move: первый ожидаемый ход единственный (остальные заметно хуже);
 * - material: после линии и лучшей защиты сторона `side` выигрывает не меньше `atLeast` единиц
 *   (шахматы: П 1, К 3, С 3, Л 5, Ф 9; шашки: простая 1, дамка 3).
 */
export type Claim =
  | { readonly kind: 'mate'; readonly moves: number }
  | { readonly kind: 'only-move' }
  | { readonly kind: 'material'; readonly side: 'w' | 'b'; readonly atLeast: number };

export type Mark = 'go' | 'hit';

/**
 * Шаг урока. Помощь убывает (06 §4.3): example — шаг 1, guided — шаги 2–3, solo — шаги 4–5.
 * Ходы: шахматы — UCI ('d1d8'); шашки — алгебраическая запись ядра ('c3-b4', 'b2:d4:f6').
 */
export interface LessonStep {
  readonly n: number;
  readonly mode: 'example' | 'guided' | 'solo';
  readonly title: string;
  readonly text: string;
  readonly position: BoardPosition;
  readonly marks?: Readonly<Record<string, Mark>>;
  /** Линии решения: ход ученика, ответ соперника, … Пусто — шаг только показывает позицию. */
  readonly expected: readonly { readonly line: readonly string[]; readonly acceptAnyMate?: boolean }[];
  /** Типичные ошибки с опровержением (06 §4.5). */
  readonly mistakes: readonly { readonly move: string; readonly reply?: string; readonly text: string }[];
  readonly claims: readonly Claim[];
}

export interface SourceRef {
  readonly sourceId: string;
  /** Где именно: 'Lesson.dc.html:138-146', 'lichess:00Mbv', 'гл. 3, с. 41'. */
  readonly locator: string;
}

export interface Lesson {
  /** 'chess.T06.L1' */
  readonly id: string;
  readonly topic: string;
  readonly game: GameId;
  readonly title: string;
  readonly steps: readonly LessonStep[];
  readonly sources: readonly SourceRef[];
  readonly provenanceId: string;
  /** В курс попадает только approved, и только если все шаги прошли проверку. */
  readonly status: 'draft' | 'approved';
}

export interface Topic {
  /** 'chess.T06', 'russian.RO3', 'international.MO3' */
  readonly id: string;
  readonly game: GameId;
  /** 'chess.rules', 'chess.tactics', 'russian.rules', … */
  readonly stage: string;
  readonly title: string;
  readonly goal: string;
  /** Шкалы не смешивать: шахматы У0–У5, русские L0–L3, международные М1–М6 (CURRICULUM §1.2). */
  readonly level: string;
  readonly circle?: number;
  readonly requires?: readonly string[];
  readonly lessonIds: readonly string[];
  /** Практика после урока: задачи Lichess по тегам или пакет шашечных задач по мотивам. */
  readonly practice?: {
    readonly source: 'lichess' | 'generated';
    readonly motifs: readonly string[];
    readonly ratingMax?: number;
    readonly size: number;
  };
  readonly status: 'draft' | 'approved';
}

/** Карточка источника (PLAN §3.6). Три разных поля: processing, evidence, license.light. */
export interface Source {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly game: GameId | 'all';
  readonly type: 'book' | 'site' | 'database' | 'rules' | 'design' | 'generated';
  readonly url?: string;
  readonly processing: 'queued' | 'reading' | 'done';
  readonly evidence: 'read' | 'known';
  readonly license: {
    /** green — CC0, общественное достояние, явное разрешение, своё; yellow — только идеи; red — не брать. */
    readonly light: 'green' | 'yellow' | 'red';
    readonly basis: string;
  };
  readonly taken: readonly string[];
}

/** Журнал происхождения урока (PLAN §3.8): откуда каждая позиция и цитата. */
export interface Provenance {
  readonly id: string;
  readonly lessonId: string;
  readonly createdBy: 'claude' | 'owner';
  readonly sources: readonly string[];
  /** Откуда позиция каждого шага: 'lichess:00Mbv', 'design/screens/Lesson.dc.html:141', 'gen:draughts-core seed 7'. */
  readonly positions: readonly { readonly step: number; readonly from: string }[];
  readonly quotes: readonly { readonly text: string; readonly sourceId: string; readonly locator: string }[];
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly edits: readonly { readonly at: string; readonly what: string }[];
}

/** Запись отчёта проверки: один шаг урока. */
export interface ReportItem {
  /** 'chess.T06.L1#1' */
  readonly ref: string;
  readonly lessonId: string;
  readonly step: number;
  readonly game: GameId;
  readonly position: BoardPosition;
  readonly marks?: Readonly<Record<string, Mark>>;
  /** Короткая подпись: название шага. */
  readonly title: string;
  /** sha256 канонического JSON шага: отчёт устарел, если шаг поменяли без новой проверки. */
  readonly hash: string;
  readonly status: ValidationStatus;
  readonly checks: readonly CheckResult[];
}

/** Проверка задач пакета Lichess движком (V3): только задачи с замечаниями плюс сводка. */
export interface PackReport {
  readonly checkedAt: string;
  readonly engine: string;
  readonly total: number;
  readonly passed: number;
  readonly removed: readonly { readonly id: string; readonly note: string }[];
}

export interface ContentReport {
  readonly checkedAt: string;
  readonly tools: readonly string[];
  readonly items: readonly ReportItem[];
  readonly lessons: readonly {
    readonly id: string;
    readonly status: ValidationStatus;
    readonly v5: CheckResult;
    /** Хеш входов V1/V5 урока (тема, источники, журнал происхождения): отчёт устарел, если они поменялись. */
    readonly hash?: string;
  }[];
}
