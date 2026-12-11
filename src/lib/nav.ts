/** Разделы приложения — в том порядке, что в шапке макетов. */
export interface NavItem {
  readonly name: string;
  readonly path: string;
  readonly label: string;
  readonly icon: 'today' | 'course' | 'puzzles' | 'library' | 'progress';
}

export const NAV_ITEMS: readonly NavItem[] = [
  { name: 'today', path: '/', label: 'Сегодня', icon: 'today' },
  { name: 'course', path: '/course', label: 'Курс', icon: 'course' },
  { name: 'puzzles', path: '/puzzles', label: 'Задачи', icon: 'puzzles' },
  { name: 'library', path: '/library', label: 'Библиотека', icon: 'library' },
  { name: 'progress', path: '/progress', label: 'Прогресс', icon: 'progress' },
];
