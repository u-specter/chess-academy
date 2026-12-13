import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadSettings, updateSettings } from '../../src/lib/settings';
import { playSound, previewSound, resetSound, unlockSound } from '../../src/lib/sound';

/** Поддельный AudioContext: считает запущенные тоны. */
class FakeAudio {
  static started = 0;
  static last: FakeAudio | null = null;
  state: string = 'suspended';
  currentTime = 0;
  destination = {};
  resumes = 0;
  constructor() {
    FakeAudio.last = this;
  }
  /** Как в браузере: контекст запускается не сразу, а после микрозадачи. */
  resume(): Promise<void> {
    this.resumes += 1;
    return Promise.resolve().then(() => {
      this.state = 'running';
    });
  }
  createOscillator() {
    const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    return { type: 'sine', frequency: param, connect: vi.fn(), start: () => (FakeAudio.started += 1), stop: vi.fn() };
  }
  createGain() {
    return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
  }
}

describe('звук хода', () => {
  beforeEach(() => {
    localStorage.clear();
    reloadSettings();
    resetSound();
    FakeAudio.started = 0;
    vi.stubGlobal('AudioContext', FakeAudio);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    reloadSettings();
    resetSound();
  });

  it('до жеста молчит, после жеста звучит', async () => {
    playSound('move');
    expect(FakeAudio.started).toBe(0);
    unlockSound();
    await new Promise((r) => setTimeout(r, 0));
    playSound('move');
    expect(FakeAudio.started).toBe(1);
    playSound('capture');
    expect(FakeAudio.started).toBe(3);
  });

  it('ход тем же касанием, что разрешает звук: звук дожидается запуска контекста', async () => {
    unlockSound();
    expect(FakeAudio.last?.state).toBe('suspended');
    playSound('capture');
    expect(FakeAudio.started).toBe(0);
    await new Promise((r) => setTimeout(r, 0));
    expect(FakeAudio.started).toBe(2);
  });

  it('прерванный контекст (Safari после сворачивания) снова запускается жестом', async () => {
    unlockSound();
    await new Promise((r) => setTimeout(r, 0));
    const audio = FakeAudio.last!;
    expect(audio.state).toBe('running');
    audio.state = 'interrupted';
    const before = audio.resumes;
    unlockSound();
    expect(audio.resumes).toBe(before + 1);
    await new Promise((r) => setTimeout(r, 0));
    playSound('move');
    expect(FakeAudio.started).toBe(1);
  });

  it('выключенный звук молчит', async () => {
    updateSettings({ sound: false });
    unlockSound();
    await previewSound();
    playSound('move');
    expect(FakeAudio.started).toBe(0);
  });

  it('пример в настройках звучит сразу', async () => {
    await previewSound();
    expect(FakeAudio.started).toBe(1);
  });

  it('нет Web Audio или он падает — без ошибок', () => {
    vi.stubGlobal('AudioContext', undefined);
    expect(() => unlockSound()).not.toThrow();
    expect(() => playSound('move')).not.toThrow();
    vi.stubGlobal('AudioContext', class {
      constructor() {
        throw new Error('нет звука');
      }
    });
    expect(() => unlockSound()).not.toThrow();
  });
});
