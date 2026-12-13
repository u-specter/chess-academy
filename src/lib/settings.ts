/**
 * Настройки показа (M7, экран «Настройки»): тема шахматной доски, координаты, звук ходов.
 * Хранятся на этом устройстве в localStorage и в файл прогресса не входят — это свойства
 * экрана, а не учёбы. Цель недели живёт в профиле прогресса (Profile.weekGoal).
 */
import { readonly, shallowRef, type Ref } from 'vue';
import { CHESS_THEMES, type ChessTheme } from '../board/themes';

export interface Settings {
  readonly boardTheme: ChessTheme;
  /** Буквы и цифры полей внутри крайних клеток доски. */
  readonly coordinates: boolean;
  /** Звук хода и взятия на доске. */
  readonly sound: boolean;
}

export const DEFAULT_SETTINGS: Settings = { boardTheme: 'wood', coordinates: true, sound: true };

export const SETTINGS_KEY = 'academy.settings';

const THEME_IDS: readonly string[] = CHESS_THEMES.map((t) => t.id);

function isTheme(v: unknown): v is ChessTheme {
  return typeof v === 'string' && THEME_IDS.includes(v);
}

/** Разбирает сохранённое значение. Неизвестное или битое поле берётся из умолчаний — по одному полю, не всё сразу. */
export function parseSettings(raw: string | null): Settings {
  if (raw === null) return DEFAULT_SETTINGS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return DEFAULT_SETTINGS;
  const o = data as Record<string, unknown>;
  return {
    boardTheme: isTheme(o.boardTheme) ? o.boardTheme : DEFAULT_SETTINGS.boardTheme,
    coordinates: typeof o.coordinates === 'boolean' ? o.coordinates : DEFAULT_SETTINGS.coordinates,
    sound: typeof o.sound === 'boolean' ? o.sound : DEFAULT_SETTINGS.sound,
  };
}

function load(): Settings {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    // localStorage закрыт (частный режим, запрет сайта) — работаем на умолчаниях
    return DEFAULT_SETTINGS;
  }
}

const state = shallowRef<Settings>(load());

/** Текущие настройки, только для чтения. Меняются через updateSettings. */
export const settings: Readonly<Ref<Settings>> = readonly(state);

/**
 * Меняет настройки и сохраняет их. Если записать не вышло, настройка всё равно действует
 * до перезапуска; возвращает false, чтобы экран мог об этом сказать.
 */
export function updateSettings(patch: Partial<Settings>): boolean {
  const next: Settings = { ...state.value, ...patch };
  state.value = next;
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** Для тестов: перечитать настройки из localStorage. */
export function reloadSettings(): void {
  state.value = load();
}
