/**
 * Полка «Библиотеки» (M8): карточки источников курса для экрана.
 *
 * Факты об источнике — из content/data/sources.json (их читает и валидатор V5).
 * Строки там — служебные пометки (пути к файлам, разделы research), поэтому тексты для экрана
 * лежат здесь, по id карточки. Условия повторяют формулировки экрана «Лицензии» (licenses/credits.ts).
 */
import type { CatalogLesson } from '../lessons/catalog';
import type { Source } from '../content/types';
import type { GameId } from '../puzzles/types';

export interface ShelfText {
  /** Что взято — продолжение строки «Взято: …». */
  readonly brief: string;
  /** Условия, как на экране «Лицензии». */
  readonly terms: string;
  /** Название и автор для экрана, если в карточке данных они со служебными пометками. */
  readonly title?: string;
  readonly author?: string;
}

export const SHELF_TEXT: Readonly<Record<string, ShelfText>> = {
  'src.lichess-puzzles': {
    title: 'База задач Lichess',
    brief: 'шахматные задачи по темам курса и часть позиций в уроках.',
    terms: 'CC0 1.0 — общественное достояние',
  },
  'src.design-mockup': {
    title: 'Макеты экранов приложения',
    author: 'Владелец проекта',
    brief: 'задача на мат Лd8# и урок «Вилка конём» из макета. На нём проверяется валидатор.',
    terms: 'Собственные',
  },
  'src.draughts-core': {
    title: 'Шашечные позиции, построенные для приложения',
    author: 'Сделаны для приложения',
    brief: 'позиции шашечных уроков и шашечные задачи. Ходы и взятия проверены ядром правил.',
    terms: 'Собственные',
  },
  'src.fide-laws': {
    brief: 'что такое шах и мат.',
    terms: 'Пересказ своими словами',
  },
  'src.minsport-2022': {
    brief: 'доска, диагонали, ход, взятие, дамка, запись, конец партии.',
    terms: 'Пересказ своими словами',
  },
  'src.fmjd-rules': {
    brief: 'номера полей, ход, взятие, дамка, конец партии.',
    terms: 'Пересказ своими словами',
  },
  'src.chess-steps': {
    brief: 'порядок первых тем курса.',
    terms: 'Только порядок тем',
  },
};

const BAND_GAME: Readonly<Record<GameId | 'all', string>> = {
  chess: 'Шахматы',
  russian: 'Русские шашки',
  international: 'Международные шашки',
  all: 'Все игры',
};

const BAND_TYPE: Readonly<Record<Source['type'], string>> = {
  book: 'книга',
  site: 'сайт',
  database: 'база',
  rules: 'правила',
  design: 'макеты',
  generated: 'своё',
};

const GAME_ORDER: readonly (GameId | 'all')[] = ['chess', 'russian', 'international', 'all'];

export type ShelfStatus = 'done' | 'connected' | 'reading' | 'queued';

export const STATUS_LABEL: Readonly<Record<ShelfStatus, string>> = {
  done: 'Разобран',
  connected: 'Подключён',
  reading: 'Читается',
  queued: 'В очереди',
};

/** Статус карточки (07 Q13): у базы «разобран» читается как «подключён», как в макете Library. */
export function shelfStatus(source: Source): ShelfStatus {
  if (source.processing === 'done') return source.type === 'database' ? 'connected' : 'done';
  return source.processing;
}

export interface ShelfLesson {
  readonly id: string;
  readonly title: string;
}

export interface ShelfCard {
  readonly id: string;
  readonly game: GameId | 'all';
  readonly band: string;
  readonly title: string;
  readonly author: string;
  readonly url?: string;
  readonly brief: string | null;
  readonly terms: string | null;
  readonly status: ShelfStatus;
  readonly light: Source['license']['light'];
  /** Уроки, которые можно открыть (прошли проверку) и которые ссылаются на источник. */
  readonly lessons: readonly ShelfLesson[];
}

/** Карточки полки: шахматы → русские → международные → общие, внутри — как в sources.json. */
export function shelfCards(sources: readonly Source[], catalog: readonly CatalogLesson[]): ShelfCard[] {
  const order = (s: Source) => GAME_ORDER.indexOf(s.game);
  return sources
    .map((s, i) => ({ s, i }))
    .sort((a, b) => order(a.s) - order(b.s) || a.i - b.i)
    .map(({ s }) => {
      const text = SHELF_TEXT[s.id];
      return {
        id: s.id,
        game: s.game,
        band: `${BAND_GAME[s.game]} · ${BAND_TYPE[s.type]}`,
        title: text?.title ?? s.title,
        author: text?.author ?? s.author,
        ...(s.url ? { url: s.url } : {}),
        brief: text?.brief ?? null,
        terms: text?.terms ?? null,
        status: shelfStatus(s),
        light: s.license.light,
        lessons: catalog
          .filter((c) => c.verified && c.lesson.sources.some((r) => r.sourceId === s.id))
          .map((c) => ({ id: c.lesson.id, title: c.lesson.title })),
      };
    });
}
