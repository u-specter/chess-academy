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

const THREADS = 1;
const HASH_MB = 64;
const READY_TIMEOUT_MS = 10_000;
/** Запас на одну позицию: глубина 20 в тактических позициях занимает доли секунды. */
const ANALYSE_TIMEOUT_MS = 60_000;

export function stockfishPath(): string {
  return process.env.STOCKFISH ?? 'stockfish';
}

/** Синхронно: нужно на этапе сбора тестов (`describe.skipIf`). */
export function hasStockfish(path: string = stockfishPath()): boolean {
  const r = spawnSync(path, [], { input: 'quit\n', timeout: 5_000, encoding: 'utf8' });
  return r.error === undefined && typeof r.stdout === 'string' && r.stdout.includes('Stockfish');
}

/** Построчный читатель stdout с ожиданием нужной строки и таймаутом. */
class LineReader {
  private buffer = '';
  private waiter: ((line: string) => void) | null = null;
  private readonly queue: string[] = [];

  push(chunk: string): void {
    this.buffer += chunk;
    const parts = this.buffer.split('\n');
    this.buffer = parts.pop() ?? '';
    for (const raw of parts) this.deliver(raw.trim());
  }

  private deliver(line: string): void {
    if (line === '') return;
    if (this.waiter) this.waiter(line);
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
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new Error(`Stockfish не ответил за ${Math.round(timeoutMs / 1000)} с: ${what}`));
      }, timeoutMs);
      this.waiter = (line) => {
        got.push(line);
        if (!done(line)) return;
        clearTimeout(timer);
        this.waiter = null;
        resolve(got);
      };
    });
  }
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

class UciEngine implements StockfishEngine {
  private chain: Promise<unknown> = Promise.resolve();
  private readonly reader = new LineReader();
  private closed = false;
  name = 'Stockfish';

  constructor(private readonly proc: ChildProcessWithoutNullStreams) {
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk: string) => this.reader.push(chunk));
  }

  send(cmd: string): void {
    if (this.closed) throw new Error('Stockfish уже закрыт');
    this.proc.stdin.write(`${cmd}\n`);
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

  private async ready(): Promise<void> {
    this.send('isready');
    await this.reader.until((l) => l === 'readyok', READY_TIMEOUT_MS, 'isready');
  }

  label(depth: number): string {
    return `${this.name.toLowerCase()}, depth ${depth}, threads ${THREADS}`;
  }

  analyse(fen: string, opts: AnalyseOptions): Promise<readonly EngineLine[]> {
    const run = this.chain.then(() =>
      this.runAnalyse(fen, opts).catch((e: unknown) => {
        // После таймаута движок в неизвестном состоянии: закрываем, следующие вызовы получат ошибку.
        this.closed = true;
        this.proc.kill('SIGKILL');
        throw e;
      }),
    );
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async runAnalyse(fen: string, opts: AnalyseOptions): Promise<readonly EngineLine[]> {
    this.send('ucinewgame');
    this.send(`setoption name MultiPV value ${opts.multipv}`);
    await this.ready();
    this.send(`position fen ${fen}`);
    const search = opts.searchmoves && opts.searchmoves.length > 0 ? ` searchmoves ${opts.searchmoves.join(' ')}` : '';
    this.send(`go depth ${opts.depth}${search}`);
    const what = `анализ позиции «${fen}» на глубине ${opts.depth}`;
    const lines = await this.reader.until((l) => l.startsWith('bestmove'), ANALYSE_TIMEOUT_MS, what);
    const last = lines[lines.length - 1] ?? '';
    if (last.startsWith('bestmove (none)')) return [];
    return parseInfoLines(lines);
  }

  async close(): Promise<void> {
    if (this.closed) return;
    try {
      this.send('quit');
    } catch {
      // процесс уже завершился — закрывать нечего
    }
    this.closed = true;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.proc.kill('SIGKILL');
        resolve();
      }, 2_000);
      this.proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
      if (this.proc.exitCode !== null) {
        clearTimeout(timer);
        resolve();
      }
    });
  }
}

export async function openStockfish(path: string = stockfishPath()): Promise<StockfishEngine> {
  const proc = spawn(path, [], { stdio: ['pipe', 'pipe', 'pipe'] });
  const failed = new Promise<never>((_, reject) => {
    proc.once('error', (e) => reject(new Error(`Не удалось запустить Stockfish («${path}»): ${e.message}`)));
  });
  const engine = new UciEngine(proc);
  try {
    await Promise.race([engine.init(), failed]);
  } catch (e) {
    proc.kill('SIGKILL');
    throw e;
  }
  return engine;
}
