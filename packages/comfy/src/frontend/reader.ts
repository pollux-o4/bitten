// ADR-0009: 워크플로 해석은 ComfyUI 프론트엔드가 한다. 숨은 브라우저에 엔진 화면을 열어 두고 한 번에 하나씩 묻는다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { WorkflowReading } from '@bitten/domain';
import { type Chrome, type ChromePage, launchChrome } from './chrome.ts';
import { findBrowser } from './find-browser.ts';

export interface ReadRequest {
  /** 엔진 주소. */
  readonly url: string;
  /** 엔진 노드 정의의 판. 바뀌면 화면을 새로 연다. */
  readonly version: string;
  readonly workflow: unknown;
  readonly values: Readonly<Record<string, unknown>>;
}

export interface FrontendReader {
  read(req: ReadRequest): Promise<WorkflowReading>;
  /** WF-003: 값을 넣은 뒤 ComfyUI가 직렬화한 노드별 widgets_values(바뀐 노드만). 저장하지 않는다. */
  widgetValues?(req: ReadRequest): Promise<Record<string, unknown[]>>;
  close(): Promise<void>;
  /** 읽는 방식(화면 안 스크립트)의 지문. 바뀌면 저장한 읽기 결과를 쓰지 않는다. */
  readonly method?: string;
}

const READY_MS = 45_000;
const READ_MS = 30_000;
/** 한 화면에서 이만큼 읽으면 새로 연다(열린 워크플로 탭이 쌓인다). */
const MAX_READS = 30;
/** 쓰지 않으면 브라우저를 닫아 메모리를 돌려준다. */
const IDLE_MS = 120_000;

interface Options {
  readonly launch?: () => Promise<Chrome>;
  readonly idleMs?: number;
}

async function launchFound(): Promise<Chrome> {
  const exe = findBrowser(process.env, process.platform, existsSync);
  if (!exe) throw new Error('워크플로를 읽을 브라우저 없음 · Chrome·Edge·Chromium 중 하나 설치 필요');
  return launchChrome(exe);
}

// 화면이 뜨기 전에는 문서가 갈릴 수 있어 app이 생길 때까지 짧게 다시 묻는다.
async function waitForApp(page: ChromePage, deadline: number): Promise<void> {
  for (;;) {
    if (await page.evaluate<boolean>('Boolean(window.app && window.LiteGraph)', 5_000).catch(() => false)) return;
    if (Date.now() > deadline) throw new Error('ComfyUI 화면이 열리지 않음 · 엔진 상태 확인 필요');
    await new Promise((r) => setTimeout(r, 100));
  }
}

export function createFrontendReader({ launch = launchFound, idleMs = IDLE_MS }: Options = {}): FrontendReader {
  const script = readFileSync(new URL('./in-page.js', import.meta.url), 'utf8');
  let chrome: Chrome | undefined;
  const pages = new Map<string, { page: ChromePage; version: string; reads: number }>();
  let tail: Promise<unknown> = Promise.resolve();
  let idle: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  async function reset(): Promise<void> {
    const old = chrome;
    chrome = undefined;
    pages.clear();
    await old?.close().catch(() => undefined);
  }

  async function open({ url, version }: ReadRequest): Promise<ChromePage> {
    const had = pages.get(url);
    if (had && !had.page.closed && had.version === version && had.reads < MAX_READS) {
      had.reads++;
      return had.page;
    }
    if (had) {
      pages.delete(url);
      await had.page.close().catch(() => undefined);
    }
    if (!chrome || chrome.closed) {
      await reset();
      chrome = await launch();
    }
    const page = await chrome.openPage(`${url}/`);
    const deadline = Date.now() + READY_MS;
    await waitForApp(page, deadline);
    const ok = await page.evaluate<boolean>(
      `${script};window.bittenPage = bittenPage;bittenPage.ready(${deadline})`,
      READY_MS,
    );
    if (!ok) throw new Error('ComfyUI 화면이 열리지 않음 · 엔진 상태 확인 필요');
    pages.set(url, { page, version, reads: 1 });
    return page;
  }

  /** fn = 화면 함수 이름(read · widgetValues). 답은 JSON 글. */
  async function once<T>(fn: string, req: ReadRequest): Promise<T> {
    const page = await open(req);
    const call = `window.bittenPage.${fn}(${JSON.stringify(req.workflow)}, ${JSON.stringify(req.values)})`;
    return JSON.parse(await page.evaluate<string>(call, READ_MS)) as T;
  }

  /** 브라우저가 죽었거나 화면이 멈췄으면 새로 띄워 한 번만 다시 한다. */
  async function attempt<T>(fn: string, req: ReadRequest): Promise<T> {
    if (stopped) throw new Error('reader closed');
    clearTimeout(idle);
    try {
      return await once<T>(fn, req).catch(async () => {
        await reset();
        return once<T>(fn, req);
      });
    } catch (err) {
      await reset();
      throw err;
    } finally {
      idle = setTimeout(() => {
        tail = tail.then(reset, reset);
      }, idleMs);
      idle.unref?.();
    }
  }
  /** 한 화면을 쓰므로 차례로 한다. */
  function queued<T>(fn: string, req: ReadRequest): Promise<T> {
    const run = tail.then(() => attempt<T>(fn, req));
    tail = run.catch(() => undefined);
    return run;
  }

  return {
    method: createHash('sha256').update(script).digest('hex').slice(0, 16),
    read: (req) => queued<WorkflowReading>('read', req),
    widgetValues: (req) => queued<Record<string, unknown[]>>('widgetValues', req),
    async close() {
      stopped = true;
      clearTimeout(idle);
      await reset();
    },
  };
}
