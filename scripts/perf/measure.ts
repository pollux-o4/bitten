import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { extname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { ROOT, seedAssets, withServers } from './harness.ts';

const RUNS = 5;
const TARGET_ASSETS = 300;
const DETAIL = process.argv.includes('--detail');
const DETAIL_TOP = DETAIL ? 200 : 0;
const BASELINE_PATH = join(ROOT, 'scripts/perf/baseline.json');

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return Math.round(value * 100) / 100;
};

const measureStaticAssets = () => {
  execFileSync('pnpm', ['--filter', './apps/web', 'build'], { cwd: ROOT, stdio: 'ignore' });
  const distDir = join(ROOT, 'apps/web/dist');
  const totals = { jsBytes: 0, jsGzipBytes: 0, cssBytes: 0, cssGzipBytes: 0, totalBytes: 0, totalGzipBytes: 0 };
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const ext = extname(entry).toLowerCase();
      if (ext !== '.js' && ext !== '.css') continue;
      const buf = readFileSync(full);
      const gz = gzipSync(buf);
      if (ext === '.js') {
        totals.jsBytes += buf.byteLength;
        totals.jsGzipBytes += gz.byteLength;
      } else {
        totals.cssBytes += buf.byteLength;
        totals.cssGzipBytes += gz.byteLength;
      }
    }
  };
  walk(distDir);
  totals.totalBytes = totals.jsBytes + totals.cssBytes;
  totals.totalGzipBytes = totals.jsGzipBytes + totals.cssGzipBytes;
  return totals;
};

/** 설치(서비스 워커 사전 보관) 때 실제로 받는 바이트: sw.js의 FILES를 브라우저처럼 br·gzip 받기로 요청. */
const measurePrecache = async (hostUrl: string) => {
  const sw = readFileSync(join(ROOT, 'apps/web/dist/sw.js'), 'utf8');
  const files = JSON.parse(/const FILES = (\[.*?\]);/.exec(sw)?.[1] ?? '[]') as string[];
  let raw = 0;
  let wire = 0;
  for (const f of ['/sw.js', ...files]) {
    raw += statSync(join(ROOT, 'apps/web/dist', f === '/' ? 'index.html' : f)).size;
    wire += await new Promise<number>((ok, fail) => {
      get(`${hostUrl}${f}`, { headers: { 'accept-encoding': 'br, gzip' } }, (res) => {
        let n = 0;
        res.on('data', (c: Buffer) => (n += c.length)).on('end', () => ok(n));
      }).on('error', fail);
    });
  }
  return { files: files.length + 1, rawBytes: raw, transferBytes: wire };
};

const measureApi = async (hostUrl: string) => {
  const endpoints = ['/api/health', '/api/workflows', '/api/assets', '/api/jobs'] as const;
  const result: Record<string, { ms: number; bytes: number }> = {};
  for (const path of endpoints) {
    const times: number[] = [];
    const sizes: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const t0 = performance.now();
      const res = await fetch(`${hostUrl}${path}`);
      const buf = await res.arrayBuffer();
      const dt = performance.now() - t0;
      if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
      times.push(dt);
      sizes.push(buf.byteLength);
    }
    result[path] = { ms: median(times), bytes: median(sizes) };
  }
  return result;
};

const measureBrowser = async (webUrl: string) => {
  const browser = await chromium.launch();
  const storageState = {
    cookies: [],
    origins: [{ origin: webUrl, localStorage: [{ name: 'bitten-install-guide', value: 'never' }] }],
  };

  type ResourceEntry = { url: string; bytes: number };
  const withMeasuredPage = async <T>(
    run: (
      page: Awaited<ReturnType<typeof browser.newPage>>,
      getTransfer: () => { total: number; resources: ResourceEntry[] },
    ) => Promise<T>,
  ): Promise<T> => {
    const context = await browser.newContext({ locale: 'ko-KR', serviceWorkers: 'block', storageState });
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      let transferBytes = 0;
      const urlByReq = new Map<string, string>();
      const bytesByUrl = new Map<string, number>();
      cdp.on('Network.responseReceived', (e: { requestId: string; response: { url: string } }) => {
        urlByReq.set(e.requestId, e.response.url);
      });
      cdp.on('Network.loadingFinished', (e: { requestId: string; encodedDataLength: number }) => {
        transferBytes += e.encodedDataLength;
        const url = urlByReq.get(e.requestId) ?? 'unknown';
        bytesByUrl.set(url, (bytesByUrl.get(url) ?? 0) + e.encodedDataLength);
      });
      return await run(page, () => ({
        total: transferBytes,
        resources: [...bytesByUrl.entries()]
          .map(([url, bytes]) => ({ url: url.replace(webUrl, ''), bytes }))
          .sort((a, b) => b.bytes - a.bytes),
      }));
    } finally {
      await context.close();
    }
  };

  try {
    const fcpList: number[] = [];
    const lcpList: number[] = [];
    const dclList: number[] = [];
    const firstBytesList: number[] = [];
    let firstResources: ResourceEntry[] = [];
    let lcpElement = '';

    for (let i = 0; i < RUNS; i++) {
      await withMeasuredPage(async (page, getTransfer) => {
        await page.addInitScript(() => {
          const w = window as Window & { __perf?: { fcp: number; lcp: number; lcpEl: string } };
          w.__perf = { fcp: 0, lcp: 0, lcpEl: '' };
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.name === 'first-contentful-paint' && w.__perf) w.__perf.fcp = entry.startTime;
            }
          }).observe({ type: 'paint', buffered: true });
          new PerformanceObserver((list) => {
            const last = list.getEntries().at(-1) as (PerformanceEntry & { element?: Element | null }) | undefined;
            if (!last || !w.__perf) return;
            w.__perf.lcp = last.startTime;
            if (last.element) w.__perf.lcpEl = `${last.element.tagName.toLowerCase()}.${last.element.className}`;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        });

        await page.goto(webUrl, { waitUntil: 'networkidle' });
        const metrics = await page.evaluate(() => {
          const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
          const p = (window as Window & { __perf?: { fcp: number; lcp: number; lcpEl: string } }).__perf;
          return {
            fcp: p?.fcp ?? 0,
            lcp: p?.lcp ?? 0,
            lcpEl: p?.lcpEl ?? '',
            dcl: nav?.domContentLoadedEventEnd ?? 0,
          };
        });
        fcpList.push(metrics.fcp);
        lcpList.push(metrics.lcp);
        dclList.push(metrics.dcl);
        const tr = getTransfer();
        firstBytesList.push(tr.total);
        if (i === RUNS - 1) {
          firstResources = tr.resources;
          lcpElement = metrics.lcpEl;
        }
      });
    }

    const galMsList: number[] = [];
    const galBytesList: number[] = [];
    let galResources: ResourceEntry[] = [];
    for (let i = 0; i < RUNS; i++) {
      await withMeasuredPage(async (page, getTransfer) => {
        const t0 = performance.now();
        await page.goto(`${webUrl}/#gallery`, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => {
          const imgs = [...document.querySelectorAll('img')];
          return imgs.some((img) => {
            const rect = img.getBoundingClientRect();
            return img.complete && img.naturalWidth > 0 && rect.width > 0 && rect.height > 0;
          });
        });
        galMsList.push(performance.now() - t0);
        const tr = getTransfer();
        galBytesList.push(tr.total);
        if (i === RUNS - 1) galResources = tr.resources;
      });
    }

    return {
      firstScreen: {
        fcpMs: median(fcpList),
        lcpMs: median(lcpList),
        domContentLoadedMs: median(dclList),
        transferBytes: median(firstBytesList),
        ...(DETAIL ? { lcpElement, resources: firstResources.slice(0, DETAIL_TOP) } : {}),
      },
      gallery: {
        firstImageMs: median(galMsList),
        transferBytes: median(galBytesList),
        ...(DETAIL ? { resources: galResources.slice(0, DETAIL_TOP) } : {}),
      },
    };
  } finally {
    await browser.close();
  }
};

const main = async (): Promise<void> => {
  const staticAssets = measureStaticAssets();
  await withServers('bitten-perf-', async ({ webUrl, hostUrl }) => {
    const seededCount = await seedAssets(hostUrl, TARGET_ASSETS);
    const api = await measureApi(hostUrl);
    const precache = await measurePrecache(hostUrl);
    const { firstScreen, gallery } = await measureBrowser(webUrl);

    const output = {
      measuredAt: new Date().toISOString(),
      runs: RUNS,
      seedAssets: seededCount,
      api,
      firstScreen,
      gallery,
      precache,
      staticAssets,
    };

    const json = `${JSON.stringify(output, null, 2)}\n`;
    if (!DETAIL) writeFileSync(BASELINE_PATH, json, 'utf8');
    process.stdout.write(json);
  });
};

await main();
