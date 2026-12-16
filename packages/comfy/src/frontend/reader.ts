// ADR-0009
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { WorkflowReading } from '@bitten/domain';
import { type Chrome, type ChromePage, launchChrome } from './chrome.ts';
import { findBrowser } from './find-browser.ts';

export interface ReadRequest {
  readonly url: string;
  readonly version: string;
  readonly workflow: unknown;
  readonly values: Readonly<Record<string, unknown>>;
}

export interface FrontendReader {
  read(req: ReadRequest): Promise<WorkflowReading>;
  widgetValues?(req: ReadRequest): Promise<Record<string, unknown[]>>;
  close(): Promise<void>;
  readonly method?: string;
}

const READY_MS = 45_000;
const READ_MS = 30_000;
// 열린 워크플로 탭 누적을 막기 위해 일정 횟수마다 페이지 재생성
const MAX_READS = 30;
// 편집·생성 중 잦은 Chrome 콜드스타트를 막기 위해 10분간 유지
const IDLE_MS = 600_000;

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

  async function once<T>(fn: string, req: ReadRequest): Promise<T> {
    const page = await open(req);
    const call = `window.bittenPage.${fn}(${JSON.stringify(req.workflow)}, ${JSON.stringify(req.values)})`;
    return JSON.parse(await page.evaluate<string>(call, READ_MS)) as T;
  }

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
