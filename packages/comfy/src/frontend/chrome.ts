// 숨은 Chrome을 파이프 CDP로 다룬다. 포트를 열지 않고, host가 죽으면 파이프가 끊겨 Chrome도 스스로 끝난다.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';

const CALL_MS = 30_000;
const KILL_GRACE_MS = 3_000;
const ARGS = [
  '--headless=new',
  '--remote-debugging-pipe',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--disable-extensions',
  '--disable-background-networking',
  '--mute-audio',
];

/** ADR-0033: ComfyUI 본체가 상태를 바꾸는 경로. 확장 경로의 POST(목록 조회 등)는 지나간다. */
const CORE_WRITES =
  /^\/(?:api\/)?(?:prompt|queue|interrupt|free|history|userdata|v2\/userdata|settings|users|upload|manager|internal)(?:[/?]|$)/;

/** 페이지와 같은 출처만. 읽기(GET/HEAD)는 모두, 그 밖은 본체 쓰기 경로가 아닐 때만. */
export function allowed(pageOrigin: string, method: string, url: string): boolean {
  if (!pageOrigin || pageOrigin === 'null') return false;
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return false;
  }
  if (target.origin !== pageOrigin) return false;
  const upper = method.toUpperCase();
  return upper === 'GET' || upper === 'HEAD' || !CORE_WRITES.test(target.pathname);
}

export interface ChromePage {
  evaluate<T>(expression: string, timeoutMs: number): Promise<T>;
  close(): Promise<void>;
  readonly closed: boolean;
}

export interface Chrome {
  openPage(url: string): Promise<ChromePage>;
  close(): Promise<void>;
  readonly closed: boolean;
}

type Params = Record<string, unknown>;
interface Message {
  id?: number;
  method?: string;
  params?: Params;
  sessionId?: string;
  result?: unknown;
  error?: { message: string };
}
interface Evaluated {
  result?: { value?: unknown };
  exceptionDetails?: { text?: string; exception?: { description?: string } };
}

/** NUL로 끊긴 JSON을 주고받는 CDP 연결. 끊기면 기다리던 호출을 모두 실패시킨다. */
function connect(out: Duplex, input: Duplex, onEvent: (m: Message) => void) {
  const waiting = new Map<number, { ok: (v: unknown) => void; fail: (e: Error) => void }>();
  let next = 0;
  let down: Error | undefined;
  let chunks: Buffer[] = [];

  function receive(raw: string) {
    const m = JSON.parse(raw) as Message;
    if (m.id === undefined) return onEvent(m);
    const call = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) call?.fail(new Error(m.error.message));
    else call?.ok(m.result);
  }
  input.on('data', (data: Buffer) => {
    let rest = data;
    for (let end = rest.indexOf(0); end >= 0; end = rest.indexOf(0)) {
      receive(Buffer.concat([...chunks, rest.subarray(0, end)]).toString());
      chunks = [];
      rest = rest.subarray(end + 1);
    }
    if (rest.length) chunks.push(rest);
  });
  const drop = (reason: string) => {
    down ??= new Error(reason);
    for (const call of waiting.values()) call.fail(down);
    waiting.clear();
  };
  for (const pipe of [out, input]) {
    pipe.on('error', () => drop('browser closed'));
    pipe.on('close', () => drop('browser closed'));
  }
  return {
    drop,
    get down() {
      return down !== undefined;
    },
    send<T>(method: string, params: Params = {}, sessionId?: string, timeoutMs = CALL_MS): Promise<T> {
      if (down) return Promise.reject(down);
      const id = ++next;
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          reject(new Error(`browser timeout: ${method}`));
        }, timeoutMs);
        waiting.set(id, {
          ok: (v) => {
            clearTimeout(timer);
            resolve(v as T);
          },
          fail: (e) => {
            clearTimeout(timer);
            reject(e);
          },
        });
        out.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
      });
    },
  };
}

export async function launchChrome(executable: string): Promise<Chrome> {
  const profile = mkdtempSync(join(tmpdir(), 'bitten-chrome-'));
  const child = spawn(executable, [...ARGS, `--user-data-dir=${profile}`, 'about:blank'], {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
  });
  const origins = new Map<string, string>();
  const cdp = connect(child.stdio[3] as Duplex, child.stdio[4] as Duplex, ({ method, params, sessionId }) => {
    if (method !== 'Fetch.requestPaused' || !sessionId) return;
    const { requestId, request } = params as { requestId: string; request: { method: string; url: string } };
    const pass = allowed(origins.get(sessionId) ?? '', request.method, request.url);
    const answer = pass
      ? cdp.send('Fetch.continueRequest', { requestId }, sessionId)
      : cdp.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }, sessionId);
    answer.catch(() => undefined);
  });
  const exited = new Promise<void>((ok) => {
    child.once('exit', () => ok());
    child.once('error', () => ok());
  });
  void exited.then(() => cdp.drop('browser closed'));

  let closing: Promise<void> | undefined;
  const close = () => {
    closing ??= (async () => {
      cdp.drop('browser closed');
      child.kill();
      const force = setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS);
      await exited;
      clearTimeout(force);
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    })();
    return closing;
  };

  async function openPage(url: string): Promise<ChromePage> {
    const { targetId } = await cdp.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
    origins.set(sessionId, new URL(url).origin);
    let shut = false;
    const page: ChromePage = {
      get closed() {
        return shut || cdp.down;
      },
      async evaluate<T>(expression: string, timeoutMs: number) {
        const params = { expression, awaitPromise: true, returnByValue: true };
        const { result, exceptionDetails: bad } = await cdp.send<Evaluated>(
          'Runtime.evaluate',
          params,
          sessionId,
          timeoutMs,
        );
        if (bad) throw new Error((bad.exception?.description ?? bad.text ?? 'evaluate failed').split('\n')[0]);
        return result?.value as T;
      },
      async close() {
        if (shut) return;
        shut = true;
        origins.delete(sessionId);
        await cdp.send('Target.closeTarget', { targetId }).catch(() => undefined);
      },
    };
    try {
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'http*' }] }, sessionId);
      const { errorText } = await cdp.send<{ errorText?: string }>('Page.navigate', { url }, sessionId);
      if (errorText) throw new Error(errorText);
    } catch (err) {
      await page.close();
      throw err;
    }
    return page;
  }

  try {
    await cdp.send('Browser.getVersion', {}, undefined, 15_000);
  } catch (err) {
    await close();
    throw err;
  }
  return {
    get closed() {
      return cdp.down;
    },
    openPage,
    close,
  };
}
