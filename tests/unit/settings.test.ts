import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, reloadSettings, settings, SETTINGS_KEY, updateSettings } from '../../src/lib/settings';

describe('parseSettings', () => {
  it('нет записи — умолчания', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('битый JSON и не объект — умолчания', () => {
    expect(parseSettings('{')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[1]')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
  });

  it('берёт верные поля и заменяет неверные по одному', () => {
    const raw = JSON.stringify({ boardTheme: 'blue', coordinates: 'нет', sound: false, extra: 1 });
    expect(parseSettings(raw)).toEqual({ boardTheme: 'blue', coordinates: true, sound: false });
  });

  it('неизвестная тема — «Дерево»', () => {
    expect(parseSettings(JSON.stringify({ boardTheme: 'draughts' })).boardTheme).toBe('wood');
  });
});

describe('updateSettings', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadSettings();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    reloadSettings();
  });

  it('меняет настройку новым объектом и сохраняет её', () => {
    const before = settings.value;
    expect(updateSettings({ coordinates: false })).toBe(true);
    expect(settings.value).not.toBe(before);
    expect(settings.value).toEqual({ ...DEFAULT_SETTINGS, coordinates: false });
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '')).toEqual({ ...DEFAULT_SETTINGS, coordinates: false });
  });

  it('после перезапуска читает сохранённое', () => {
    updateSettings({ boardTheme: 'gray', sound: false });
    reloadSettings();
    expect(settings.value).toEqual({ boardTheme: 'gray', coordinates: true, sound: false });
  });

  it('запись запрещена — настройка действует, ответ false', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(updateSettings({ boardTheme: 'green' })).toBe(false);
    expect(settings.value.boardTheme).toBe('green');
  });
});
