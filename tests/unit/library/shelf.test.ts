import { describe, expect, it } from 'vitest';
import type { Lesson, Source } from '../../../src/content/types';
import type { CatalogLesson } from '../../../src/lessons/catalog';
import { CONTENT_CREDITS } from '../../../src/licenses/credits';
import { SHELF_TEXT, shelfCards, shelfStatus } from '../../../src/library/shelf';
import RAW_SOURCES from '../../../src/content/data/sources.json';


const SOURCES = RAW_SOURCES as Source[];

const source = (over: Partial<Source>): Source => ({
  id: 'src.x',
  title: 'X',
  author: 'A',
  game: 'chess',
  type: 'book',
  processing: 'done',
  evidence: 'read',
  license: { light: 'green', basis: 'b' },
  taken: [],
  ...over,
});

const entry = (id: string, sourceIds: string[], verified = true): CatalogLesson => ({
  lesson: { id, title: `Урок ${id}`, sources: sourceIds.map((sourceId) => ({ sourceId, locator: '' })) } as unknown as Lesson,
  topic: null,
  verified,
  sources: [],
});

describe('тексты полки', () => {
  it('у каждой карточки sources.json есть текст для экрана, и лишних нет', () => {
    expect(Object.keys(SHELF_TEXT).sort()).toEqual(SOURCES.map((s) => s.id).sort());
  });

  it('служебные пометки на экран не попадают', () => {
    for (const t of Object.values(SHELF_TEXT)) {
      expect(`${t.brief} ${t.terms}`).not.toMatch(/research|\.json|\.ts\b|\.html|§|src\.|chess\.T|russian\.R|international\.M/);
    }
  });

  it('названия и авторы на экране — без путей к файлам и пометок разработки', () => {
    for (const c of shelfCards(SOURCES, [])) {
      expect(`${c.title} ${c.author}`).not.toMatch(/[\w*]+\.(csv|zst|html|ts|json)\b|src\/|design\/|Claude Code/);
    }
  });

  it('условия совпадают с формулировками экрана «Лицензии»', () => {
    const terms = new Set(CONTENT_CREDITS.map((c) => c.terms));
    for (const t of Object.values(SHELF_TEXT)) expect(terms, t.terms).toContain(t.terms);
  });

  it('у жёлтых источников условие — пересказ или порядок, не «Собственные» и не CC0', () => {
    for (const s of SOURCES.filter((x) => x.license.light === 'yellow')) {
      expect(SHELF_TEXT[s.id]?.terms).toMatch(/своими словами|Только порядок/);
    }
  });
});

describe('статус источника (Q13)', () => {
  it('база «подключена», остальное — по processing', () => {
    expect(shelfStatus(source({ type: 'database' }))).toBe('connected');
    expect(shelfStatus(source({ type: 'book' }))).toBe('done');
    expect(shelfStatus(source({ processing: 'reading' }))).toBe('reading');
    expect(shelfStatus(source({ type: 'database', processing: 'queued' }))).toBe('queued');
  });
});

describe('карточки полки', () => {
  it('порядок: шахматы, русские, международные, общие; внутри — как в файле', () => {
    const cards = shelfCards(
      [
        source({ id: 'a', game: 'all' }),
        source({ id: 'i', game: 'international' }),
        source({ id: 'c1' }),
        source({ id: 'r', game: 'russian' }),
        source({ id: 'c2' }),
      ],
      [],
    );
    expect(cards.map((c) => c.id)).toEqual(['c1', 'c2', 'r', 'i', 'a']);
  });

  it('полоса «игра · вид», текст из SHELF_TEXT, ссылка только если есть', () => {
    const [lichess] = shelfCards(SOURCES.filter((s) => s.id === 'src.lichess-puzzles'), []);
    expect(lichess).toMatchObject({ band: 'Шахматы · база', status: 'connected', light: 'green', url: 'https://database.lichess.org/#puzzles' });
    expect(lichess?.brief).toContain('шахматные задачи');
    const [own] = shelfCards([source({ id: 'src.nope', game: 'all', type: 'generated' })], []);
    expect(own).toMatchObject({ band: 'Все игры · своё', brief: null, terms: null });
    expect(own).not.toHaveProperty('url');
  });

  it('уроки — только прошедшие проверку и ссылающиеся на источник', () => {
    const [card] = shelfCards(
      [source({ id: 'src.x' })],
      [entry('ok', ['src.x']), entry('other', ['src.y']), entry('failed', ['src.x'], false)],
    );
    expect(card?.lessons).toEqual([{ id: 'ok', title: 'Урок ok' }]);
  });
});
