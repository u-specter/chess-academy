/// <reference types="node" />
/**
 * Обёртка UCI над Stockfish (только Node: скрипты и тесты; в приложение не попадает, GPL — инструмент
 * на машине владельца). Детерминизм (CONTRACT.md): Threads 1, Hash 64, ucinewgame + isready перед
 * каждой позицией, только фиксированная глубина — ни времени, ни узлов.
 */
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';

export interface EngineLine {
  /** Первый ход линии, UCI. */
  readonly move: string;
  /** Оценка в сантипешках с точки зрения стороны, чей ход. */
  readonly scoreCp?: number;
  /** Мат в N ходов: > 0 — ставит сторона, чей ход; < 0 — ставят ей; 0 — мат уже на доске. */
  readonly mate?: number;
  readonly pv: readonly string[];
}

export interface AnalyseOptions {
  readonly multipv: number;
  readonly depth: number;
  /** Искать только среди этих ходов (UCI `go searchmoves`). */
  readonly searchmoves?: readonly string[];
}

export interface StockfishEngine {
  /** 'Stockfish 19' — из ответа `id name`. */
  readonly name: string;
  /** Подпись для CheckResult.by: 'stockfish 19, depth 20, threads 1'. */
  label(depth: number): string;
  /** Пустой массив — ходов нет (мат или пат на доске). */
  analyse(fen: string, opts: AnalyseOptions): Promise<readonly EngineLine[]>;
  close(): Promise<void>;
}

export interface OpenOptions {
  /** Аргументы процесса (в тестах — путь к поддельному движку для `node`). */
  readonly args?: readonly string[];
  /** Сколько ждать один анализ; по умолчанию ANALYSE_TIMEOUT_MS. */
  readonly analyseTimeoutMs?: number;
}

const THREADS = 1;
const HASH_MB = 64;
const READY_TIMEOUT_MS = 10_000;
const KILL_GRACE_MS = 2_000;
/** Запас на одну позицию: глубина 20 в тактических позициях занимает доли секунды. */
export const ANALYSE_TIMEOUT_MS = 60_000;

export function stockfishPath(): string {
  return process.env.STOCKFISH ?? 'stockfish';
}

/** Синхронно: нужно на этапе сбора тестов (`describe.skipIf`). */
export function hasStockfish(path: string = stockfishPath()): boolean {
  const r = spawnSync(path, [], { input: 'quit\n', timeout: 5_000, encoding: 'utf8' });
  return r.error === undefined && typeof r.stdout === 'string' && r.stdout.includes('Stockfish');
}

interface Waiter {
  readonly onLine: (line: string) => void;
  readonly onFail: (e: Error) => void;
}

/** Построчный читатель stdout одного процесса: ожидание нужной строки, таймаут, падение процесса. */
class LineReader {
  private buffer = '';
  private waiter: Waiter | null = null;
  private readonly queue: string[] = [];
  private dead: Error | null = null;

  push(chunk: string): void {
    this.buffer += chunk;
    const parts = this.buffer.split('\n');
    this.buffer = parts.pop() ?? '';
    for (const raw of parts) this.deliver(raw.trim());
  }

  /** Процесс завершился: текущее ожидание отклоняется сразу, новые — тоже. */
  fail(e: Error): void {
    this.dead = e;
    this.waiter?.onFail(e);
  }

  private deliver(line: string): void {
    if (line === '') return;
    if (this.waiter) this.waiter.onLine(line);
    else this.queue.push(line);
  }

  /** Собирает строки, пока `done(line)` не вернёт true; возвращает все собранные. */
  async until(done: (line: string) => boolean, timeoutMs: number, what: string): Promise<string[]> {
    const got: string[] = [];
    while (this.queue.length > 0) {
      const line = this.queue.shift() as string;
      got.push(line);
      if (done(line)) return got;
    }
    if (this.dead) throw this.dead;
    return new Promise((resolve, reject) => {
      const finish = (err: Error | null): void => {
        clearTimeout(timer);
        this.waiter = null;
        if (err) reject(err);
        else resolve(got);
      };
      const timer = setTimeout(() => finish(new Error(`Stockfish не ответил за ${formatSeconds(timeoutMs)}: ${what}`)), timeoutMs);
      this.waiter = {
        onLine: (line) => {
          got.push(line);
          if (done(line)) finish(null);
        },
        onFail: (e) => finish(new Error(`${e.message}: ${what}`)),
      };
    });
  }
}

function formatSeconds(ms: number): string {
  return ms >= 1000 ? `${Math.round(ms / 1000)} с` : `${ms} мс`;
}

const INFO_RE = /^info .*\bdepth (\d+)\b.*\bmultipv (\d+)\b.*\bscore (cp|mate) (-?\d+)\b(.*)$/;

/** Последняя полная (не upperbound/lowerbound) строка info на каждую multipv. */
export function parseInfoLines(lines: readonly string[]): EngineLine[] {
  const byIndex = new Map<number, EngineLine>();
  for (const line of lines) {
    const m = INFO_RE.exec(line);
    if (!m || /\b(upperbound|lowerbound)\b/.test(line)) continue;
    const pvMatch = / pv (.+)$/.exec(m[5] ?? '');
    const pv = pvMatch ? (pvMatch[1] ?? '').trim().split(/\s+/) : [];
    if (pv.length === 0) continue;
    const value = Number(m[4]);
    const score = m[3] === 'cp' ? { scoreCp: value } : { mate: value };
    byIndex.set(Number(m[2]), { move: pv[0] as string, pv, ...score });
  }
  return [...byIndex.keys()].sort((a, b) => a - b).map((k) => byIndex.get(k) as EngineLine);
}

/** Один запущенный процесс движка. */
class UciProcess {
  readonly reader = new LineReader();
  name = 'Stockfish';

  constructor(readonly proc: ChildProcessWithoutNullStreams) {
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk: string) => this.reader.push(chunk));
    proc.stdin.on('error', () => undefined);
    proc.once('exit', (code, signal) => {
      this.reader.fail(new Error(`процесс Stockfish завершился (код ${code ?? '—'}, сигнал ${signal ?? '—'})`));
    });
    proc.once('error', (e) => this.reader.fail(new Error(`процесс Stockfish: ${e.message}`)));
  }

  get alive(): boolean {
    return this.proc.exitCode === null && this.proc.signalCode === null;
  }

  send(cmd: string): void {
    if (!this.alive) throw new Error('процесс Stockfish завершился');
    this.proc.stdin.write(`${cmd}\n`);
  }

  async ready(): Promise<void> {
    this.send('isready');
    await this.reader.until((l) => l === 'readyok', READY_TIMEOUT_MS, 'isready');
  }

  async init(): Promise<void> {
    this.send('uci');
    const lines = await this.reader.until((l) => l === 'uciok', READY_TIMEOUT_MS, 'uci');
    const id = lines.find((l) => l.startsWith('id name '));
    if (id) this.name = id.slice('id name '.length).trim();
    this.send(`setoption name Threads value ${THREADS}`);
    this.send(`setoption name Hash value ${HASH_MB}`);
    await this.ready();
  }

  async stop(): Promise<void> {
    if (!this.alive) return;
    const exited = new Promise<void>((resolve) => this.proc.once('exit', () => resolve()));
    try {
      this.send('quit');
    } catch {
      // процесс уже завершился — закрывать нечего
    }
    const timer = setTimeout(() => this.proc.kill('SIGKILL'), KILL_GRACE_MS);
    await exited;
    clearTimeout(timer);
  }
}

async function startProcess(path: string, args: readonly string[]): Promise<UciProcess> {
  const p = new UciProcess(spawn(path, [...args], { stdio: ['pipe', 'pipe', 'pipe'] }));
  try {
    await p.init();
  } catch (e) {
    p.proc.kill('SIGKILL');
    const why = e instanceof Error ? e.message : String(e);
    throw new Error(`Не удалось запустить Stockfish («${path}»): ${why}`);
  }
  return p;
}

/**
 * Движок с перезапуском: после таймаута или падения процесс убивается, и следующий analyse
 * запускает новый. Так «неуспевшей» оказывается только одна позиция, а не все следующие.
 */
class UciEngine implements StockfishEngine {
  private chain: Promise<unknown> = Promise.resolve();
  private closed = false;

  constructor(
    private current: UciProcess | null,
    private readonly path: string,
    private readonly opts: OpenOptions,
  ) {}

  get name(): string {
    return this.current?.name ?? 'Stockfish';
  }

  label(depth: number): string {
    return `${this.name.toLowerCase()}, depth ${depth}, threads ${THREADS}`;
  }

  analyse(fen: string, opts: AnalyseOptions): Promise<readonly EngineLine[]> {
    const run = this.chain.then(() => this.guarded(fen, opts));
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async guarded(fen: string, opts: AnalyseOptions): Promise<readonly EngineLine[]> {
    if (this.closed) throw new Error('Stockfish уже закрыт');
    if (!this.current || !this.current.alive) this.current = await startProcess(this.path, this.opts.args ?? []);
    const p = this.current;
    try {
      return await this.runAnalyse(p, fen, opts);
    } catch (e) {
      // Состояние движка неизвестно: убиваем, следующий вызов запустит новый процесс.
      p.proc.kill('SIGKILL');
      if (this.current === p) this.current = null;
      throw e;
    }
  }

  private async runAnalyse(p: UciProcess, fen: string, opts: AnalyseOptions): Promise<readonly EngineLine[]> {
    p.send('ucinewgame');
    p.send(`setoption name MultiPV value ${opts.multipv}`);
    await p.ready();
    p.send(`position fen ${fen}`);
    const search = opts.searchmoves && opts.searchmoves.length > 0 ? ` searchmoves ${opts.searchmoves.join(' ')}` : '';
    p.send(`go depth ${opts.depth}${search}`);
    const what = `анализ позиции «${fen}» на глубине ${opts.depth}`;
    const timeout = this.opts.analyseTimeoutMs ?? ANALYSE_TIMEOUT_MS;
    const lines = await p.reader.until((l) => l.startsWith('bestmove'), timeout, what);
    const last = lines[lines.length - 1] ?? '';
    if (last.startsWith('bestmove (none)')) return [];
    return parseInfoLines(lines);
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.chain;
    await this.current?.stop();
    this.current = null;
  }
}

export async function openStockfish(path: string = stockfishPath(), opts: OpenOptions = {}): Promise<StockfishEngine> {
  return new UciEngine(await startProcess(path, opts.args ?? []), path, opts);
}
