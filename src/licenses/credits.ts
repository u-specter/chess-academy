/**
 * Чьё в приложении и на каких условиях (08 §9 п. 2). Один источник и для экрана «Лицензии»,
 * и для шапки файла LICENSES.txt (его собирает scripts/licenses-plugin.ts).
 * Тексты — для ученика: что взято и как, без внутренних пометок из sources.json.
 */

export interface CreditLink {
  readonly label: string;
  readonly url: string;
}

export interface Credit {
  readonly id: string;
  readonly title: string;
  /** Чьё: автор, организация или «сделано для приложения». */
  readonly who: string;
  /** Лицензия или условие использования. */
  readonly terms: string;
  /** Что именно взято и как. */
  readonly note: string;
  readonly links: readonly CreditLink[];
}

export const CONTENT_CREDITS: readonly Credit[] = [
  {
    id: 'lichess-puzzles',
    title: 'Шахматные задачи',
    who: 'База задач Lichess, lichess.org',
    terms: 'CC0 1.0 — общественное достояние',
    note: 'Позиции и решения задач, часть позиций в уроках. У каждой задачи сохранена ссылка на партию, из которой она взята.',
    links: [{ label: 'database.lichess.org', url: 'https://database.lichess.org/#puzzles' }],
  },
  {
    id: 'own-draughts',
    title: 'Шашечные задачи и позиции уроков',
    who: 'Сделаны для приложения',
    terms: 'Собственные',
    note: 'Позиции расставлены для приложения, ходы и взятия проверены собственным ядром правил шашек.',
    links: [],
  },
  {
    id: 'rules',
    title: 'Правила игр',
    who: 'ФИДЕ, Минспорт России, FMJD',
    terms: 'Пересказ своими словами',
    note: 'Правила шахмат, русских и международных шашек изложены в уроках своими словами. Тексты документов не копировались.',
    links: [
      { label: 'Правила ФИДЕ', url: 'https://handbook.fide.com/chapter/E012023' },
      { label: 'Правила Минспорта', url: 'https://legalacts.ru/doc/pravila-vida-sporta-shashki-utv-prikazom-minsporta-rossii-ot_1/' },
      { label: 'Правила FMJD', url: 'https://fmjd.org/downloads/FMJD_Annexes_2024_8-sig.pdf' },
    ],
  },
  {
    id: 'steps',
    title: 'Порядок первых тем',
    who: '«Метод шагов», R. Brunia, C. van Wijgerden',
    terms: 'Только порядок тем',
    note: 'Из оглавлений книг взят порядок тем. Позиций и текста из книг в приложении нет.',
    links: [{ label: 'chess-steps.com', url: 'https://www.chess-steps.com/books-step-1.php' }],
  },
];

export const DESIGN_CREDITS: readonly Credit[] = [
  {
    id: 'cburnett',
    title: 'Шахматные фигуры',
    who: 'Colin M.L. Burnett (Cburnett), Wikimedia Commons',
    terms: 'BSD, 3 пункта',
    note: 'Рисунки фигур без изменений, добавлен только атрибут viewBox для масштаба.',
    links: [{ label: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/wiki/File:Chess_klt45.svg' }],
  },
  {
    id: 'nunito',
    title: 'Шрифт Nunito',
    who: 'The Nunito Project Authors',
    terms: 'SIL Open Font License 1.1',
    note: 'Шрифт всего интерфейса, файлы шрифта встроены в приложение.',
    links: [{ label: 'github.com/googlefonts/nunito', url: 'https://github.com/googlefonts/nunito' }],
  },
  {
    id: 'own-design',
    title: 'Макеты, иконки и звуки',
    who: 'Сделаны для приложения',
    terms: 'Собственные',
    note: 'Иконки нарисованы для приложения. Звуки ходов синтезируются в самом приложении — звуковых файлов нет.',
    links: [],
  },
];

/** Используется при подготовке курса, но в приложение не входит. */
export const NOT_SHIPPED: readonly Credit[] = [
  {
    id: 'stockfish',
    title: 'Stockfish',
    who: 'The Stockfish developers',
    terms: 'GPL-3.0',
    note: 'Шахматный движок проверяет решения задач и уроков на компьютере автора курса. В приложение не входит.',
    links: [{ label: 'stockfishchess.org', url: 'https://stockfishchess.org/' }],
  },
];

/** Зачем приложению пакет — по имени npm. */
export function packageRole(name: string): string {
  if (name.startsWith('@vue/')) return 'Vue — интерфейс';
  if (name.startsWith('workbox-')) return 'работа без сети';
  const roles: Readonly<Record<string, string>> = {
    'vue-router': 'переходы между экранами',
    'chess.js': 'правила шахмат',
    idb: 'хранение прогресса на устройстве',
    'ts-fsrs': 'сроки реванша',
    '@fontsource/nunito': 'шрифт Nunito',
  };
  return roles[name] ?? '';
}

/** Шапка файла LICENSES.txt: те же сведения, что на экране, простым текстом. */
export function noticesHeader(): string {
  const block = (c: Credit): string =>
    [`${c.title} — ${c.who}`, `Условия: ${c.terms}.`, c.note, ...c.links.map((l) => `${l.label}: ${l.url}`)].join('\n');
  const part = (title: string, list: readonly Credit[]): string =>
    `${title}\n${'-'.repeat(title.length)}\n\n${list.map(block).join('\n\n')}`;
  return [
    'Академия шахмат и шашек — лицензии и источники\n==============================================',
    part('Задачи и уроки', CONTENT_CREDITS),
    part('Оформление', DESIGN_CREDITS),
    part('Не входит в приложение', NOT_SHIPPED),
    'Ниже — полные тексты лицензий: фигуры Cburnett и все пакеты, код которых входит в приложение.',
  ].join('\n\n');
}
