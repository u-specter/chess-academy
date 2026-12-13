/**
 * Звук хода и взятия. Тоны синтезируются Web Audio — без звуковых файлов и без вопроса об их лицензии
 * (PLAN §риски п. 7, 09 §5). На iPhone такой звук глушится переключателем «бесшумно» — это уместно.
 * Любой сбой звука молчит: звук не должен мешать ходу.
 */
import { settings } from './settings';

/** Что озвучить: ход или взятие. */
export type BoardChange = 'move' | 'capture';

type AudioCtor = typeof AudioContext;

/** Звук, который ждёт запуска контекста дольше этого, уже не к месту — не играем. */
const LATE_MS = 300;

interface Tone {
  readonly freq: number;
  readonly endFreq: number;
  readonly seconds: number;
  readonly volume: number;
  readonly wave: OscillatorType;
}

/** Короткий «стук» хода и более низкий и громкий — взятия. */
const TONES: Readonly<Record<BoardChange, readonly Tone[]>> = {
  move: [{ freq: 520, endFreq: 380, seconds: 0.07, volume: 0.22, wave: 'triangle' }],
  capture: [
    { freq: 300, endFreq: 180, seconds: 0.11, volume: 0.3, wave: 'triangle' },
    { freq: 900, endFreq: 500, seconds: 0.04, volume: 0.12, wave: 'square' },
  ],
};

let ctx: AudioContext | null = null;

function audioCtor(): AudioCtor | null {
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Готовит звук. Вызывать из обработчика жеста: Safari запускает AudioContext только по touchend/click,
 * Chrome — и по pointerup. Состояние 'interrupted' (Safari после сворачивания, звонка) тоже снимается здесь.
 * Ответ соперника звучит позже, по таймеру, — к тому времени контекст уже запущен.
 */
export function unlockSound(): void {
  if (!settings.value.sound) return;
  try {
    if (!ctx) {
      const Ctor = audioCtor();
      if (!Ctor) return;
      ctx = new Ctor();
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  } catch {
    ctx = null;
  }
}

/** Снимать блокировку звука по любому жесту на странице: так звучит и первый ход, и ответ соперника. */
export function installSoundUnlock(target: Pick<Document, 'addEventListener'> = document): void {
  const options = { capture: true, passive: true } as const;
  for (const type of ['pointerup', 'touchend', 'click', 'keydown'] as const) target.addEventListener(type, unlockSound, options);
}

function playTone(audio: AudioContext, tone: Tone): void {
  const start = audio.currentTime;
  const end = start + tone.seconds;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = tone.wave;
  osc.frequency.setValueAtTime(tone.freq, start);
  osc.frequency.exponentialRampToValueAtTime(tone.endFreq, end);
  gain.gain.setValueAtTime(tone.volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, end);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(start);
  osc.stop(end + 0.01);
}

function playNow(audio: AudioContext, kind: BoardChange): void {
  try {
    for (const tone of TONES[kind]) playTone(audio, tone);
  } catch {
    // Тишина вместо ошибки
  }
}

/**
 * Сыграть звук хода. Звук выключен или ещё не разрешён жестом — тишина.
 * Контекст ещё запускается (ход сделан тем же касанием, что его разрешает) — звук дождётся запуска, но не дольше LATE_MS.
 */
export function playSound(kind: BoardChange): void {
  const audio = ctx;
  if (!settings.value.sound || !audio) return;
  if (audio.state === 'running') {
    playNow(audio, kind);
    return;
  }
  const asked = Date.now();
  void audio
    .resume()
    .then(() => {
      if (audio.state === 'running' && Date.now() - asked <= LATE_MS && settings.value.sound) playNow(audio, kind);
    })
    .catch(() => undefined);
}

/** Пример звука на экране настроек: включили звук — сразу слышно, какой он. Вызывать по касанию. */
export async function previewSound(): Promise<void> {
  unlockSound();
  if (!ctx) return;
  try {
    if (ctx.state !== 'running') await ctx.resume();
  } catch {
    return;
  }
  if (ctx.state === 'running') playNow(ctx, 'move');
}

/** Для тестов: забыть контекст. */
export function resetSound(): void {
  ctx = null;
}
