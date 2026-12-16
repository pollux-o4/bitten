// ADR-0009
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { SurfaceEvent, SurfaceOutcome, WorkflowReading } from '@bitten/domain';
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
  /** WF-004: 단추를 누르고 결과 화면을 돌려준다. */
  act?(req: ReadRequest, action: string): Promise<SurfaceOutcome>;
  /** WF-004: 비춘 대화창의 손을 같은 화면에 전한다. 화면을 다시 열지 않는다. */
  interact?(req: Pick<ReadRequest, 'url' | 'version'>, event: SurfaceEvent): Promise<SurfaceOutcome>;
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
  // 비추기(surface)가 먼저 깔려야 읽기(in-page)가 쓴다. 경로는 글자 그대로 둬야 knip이 따라간다.
  const script = [new URL('./surface.js', import.meta.url), new URL('./in-page.js', import.meta.url)]
    .map((f) => readFileSync(f, 'utf8'))
    .join(';\n');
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

  async function open({ url, version }: Pick<ReadRequest, 'url' | 'version'>): Promise<ChromePage> {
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

  const callOf = (fn: string, args: readonly unknown[]) =>
    `window.bittenPage.${fn}(${args.map((a) => JSON.stringify(a)).join(', ')})`;

  async function once<T>(req: Pick<ReadRequest, 'url' | 'version'>, call: string): Promise<T> {
    const page = await open(req);
    return JSON.parse(await page.evaluate<string>(call, READ_MS)) as T;
  }

  /** 한 번 실패하면 브라우저를 새로 띄워 다시 한다(retry=false면 그대로 실패: 화면 상태가 사라졌으므로). */
  async function attempt<T>(req: Pick<ReadRequest, 'url' | 'version'>, call: string, retry: boolean): Promise<T> {
    if (stopped) throw new Error('reader closed');
    clearTimeout(idle);
    try {
      return await once<T>(req, call).catch(async (err) => {
        await reset();
        if (!retry) throw err;
        return once<T>(req, call);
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
  function queued<T>(req: Pick<ReadRequest, 'url' | 'version'>, call: string, retry = true): Promise<T> {
    const run = tail.then(() => attempt<T>(req, call, retry));
    tail = run.catch(() => undefined);
    return run;
  }
  const withValues = (fn: string, req: ReadRequest, ...rest: unknown[]) =>
    callOf(fn, [req.workflow, req.values, ...rest]);

  return {
    method: createHash('sha256').update(script).digest('hex').slice(0, 16),
    read: (req) => queued<WorkflowReading>(req, withValues('read', req)),
    widgetValues: (req) => queued<Record<string, unknown[]>>(req, withValues('widgetValues', req)),
    act: (req, action) => queued<SurfaceOutcome>(req, withValues('act', req, action), false),
    interact: (req, event) => queued<SurfaceOutcome>(req, callOf('interact', [event]), false),
    async close() {
      stopped = true;
      clearTimeout(idle);
      await reset();
    },
  };
}
