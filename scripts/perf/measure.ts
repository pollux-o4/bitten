import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const RUNS = 5;
const TARGET_ASSETS = 300;
const ROOT = resolve(new URL('../..', import.meta.url).pathname);
const BASELINE_PATH = join(ROOT, 'scripts/perf/baseline.json');

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return Math.round(value * 100) / 100;
};

const freePort = (): Promise<number> =>
  new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('failed to allocate port')));
        return;
      }
      const { port } = addr;
      srv.close((err) => (err ? reject(err) : resolvePort(port)));
    });
  });

const waitForUrl = async (url: string, timeoutMs = 30_000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
};

const killTree = async (proc: ChildProcess): Promise<void> => {
  if (!proc.pid || proc.exitCode !== null) return;
  try {
    process.kill(-proc.pid, 'SIGTERM');
  } catch {
    proc.kill('SIGTERM');
  }
  await new Promise<void>((done) => {
    const timer = setTimeout(() => {
      if (proc.pid && proc.exitCode === null) {
        try {
          process.kill(-proc.pid, 'SIGKILL');
        } catch {
          proc.kill('SIGKILL');
        }
      }
      done();
    }, 3_000);
    proc.once('exit', () => {
      clearTimeout(timer);
      done();
    });
  });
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

const seedAssets = async (hostUrl: string, count: number): Promise<number> => {
  const graph = {
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: 'perf baseline seed' } },
    '8': { class_type: 'KSampler', inputs: { model: ['1', 0], positive: ['5', 0], seed: 1, steps: 8, cfg: 1 } },
    '10': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'perf' } },
  };
  const imported = await fetch(`${hostUrl}/api/workflows/imports?name=perf-seed.json`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(graph),
  });
  if (!imported.ok) throw new Error(`workflow import failed: ${imported.status}`);
  const { id } = (await imported.json()) as { id: string };

  const batchSize = 25;
  for (let i = 0; i < count; i += batchSize) {
    const batch = Array.from({ length: Math.min(batchSize, count - i) }, () =>
      fetch(`${hostUrl}/api/workflows/${encodeURIComponent(id)}/runs`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      }).then((r) => {
        if (!r.ok) throw new Error(`workflow run failed: ${r.status}`);
      }),
    );
    await Promise.all(batch);
  }

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${hostUrl}/api/assets`);
    if (res.ok) {
      const list = (await res.json()) as unknown[];
      if (list.length >= count) return list.length;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${count} seeded assets`);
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

  const withMeasuredPage = async <T>(
    run: (page: Awaited<ReturnType<typeof browser.newPage>>, getTransferBytes: () => number) => Promise<T>,
  ): Promise<T> => {
    const context = await browser.newContext({ locale: 'ko-KR', serviceWorkers: 'block', storageState });
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      let transferBytes = 0;
      cdp.on('Network.loadingFinished', (e: { encodedDataLength: number }) => {
        transferBytes += e.encodedDataLength;
      });
      return await run(page, () => transferBytes);
    } finally {
      await context.close();
    }
  };

  try {
    const fcpList: number[] = [];
    const lcpList: number[] = [];
    const dclList: number[] = [];
    const firstBytesList: number[] = [];

    for (let i = 0; i < RUNS; i++) {
      await withMeasuredPage(async (page, getTransferBytes) => {
        await page.addInitScript(() => {
          const w = window as Window & { __perf?: { fcp: number; lcp: number } };
          w.__perf = { fcp: 0, lcp: 0 };
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.name === 'first-contentful-paint' && w.__perf) w.__perf.fcp = entry.startTime;
            }
          }).observe({ type: 'paint', buffered: true });
          new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const last = entries[entries.length - 1];
            if (last && w.__perf) w.__perf.lcp = last.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        });

        await page.goto(webUrl, { waitUntil: 'networkidle' });
        const metrics = await page.evaluate(() => {
          const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
          const p = (window as Window & { __perf?: { fcp: number; lcp: number } }).__perf;
          return {
            fcp: p?.fcp ?? 0,
            lcp: p?.lcp ?? 0,
            dcl: nav?.domContentLoadedEventEnd ?? 0,
          };
        });
        fcpList.push(metrics.fcp);
        lcpList.push(metrics.lcp);
        dclList.push(metrics.dcl);
        firstBytesList.push(getTransferBytes());
      });
    }

    const galMsList: number[] = [];
    const galBytesList: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      await withMeasuredPage(async (page, getTransferBytes) => {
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
        galBytesList.push(getTransferBytes());
      });
    }

    return {
      firstScreen: {
        fcpMs: median(fcpList),
        lcpMs: median(lcpList),
        domContentLoadedMs: median(dclList),
        transferBytes: median(firstBytesList),
      },
      gallery: {
        firstImageMs: median(galMsList),
        transferBytes: median(galBytesList),
      },
    };
  } finally {
    await browser.close();
  }
};

const main = async (): Promise<void> => {
  const staticAssets = measureStaticAssets();
  const dataDir = mkdtempSync(join(tmpdir(), 'bitten-perf-'));
  const [webPort, hostPort, fakeComfyPort] = await Promise.all([freePort(), freePort(), freePort()]);
  const webUrl = `http://127.0.0.1:${webPort}`;
  const hostUrl = `http://127.0.0.1:${hostPort}`;
  const procs: ChildProcess[] = [];

  try {
    procs.push(
      spawn('node', ['apps/web/e2e/support/fake-comfy.ts', String(fakeComfyPort)], {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
      }),
    );
    await waitForUrl(`http://127.0.0.1:${fakeComfyPort}/system_stats`);

    procs.push(
      spawn('pnpm', ['--filter', '@bitten/host', 'start'], {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
        env: {
          ...process.env,
          BITTEN_FAKE: '1',
          BITTEN_ENGINES: '',
          BITTEN_MODEL_DIRS: '',
          BITTEN_PORT: String(hostPort),
          BITTEN_DATA_DIR: dataDir,
        },
      }),
    );
    await waitForUrl(`${hostUrl}/api/health`);

    procs.push(
      spawn('node', ['apps/web/e2e/support/web-static.ts', String(webPort), hostUrl], {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
      }),
    );
    await waitForUrl(webUrl);

    const seededCount = await seedAssets(hostUrl, TARGET_ASSETS);
    const api = await measureApi(hostUrl);
    const { firstScreen, gallery } = await measureBrowser(webUrl);

    const output = {
      measuredAt: new Date().toISOString(),
      runs: RUNS,
      seedAssets: seededCount,
      api,
      firstScreen,
      gallery,
      staticAssets,
    };

    const json = `${JSON.stringify(output, null, 2)}\n`;
    writeFileSync(BASELINE_PATH, json, 'utf8');
    process.stdout.write(json);
  } finally {
    await Promise.all(procs.map(killTree));
    rmSync(dataDir, { recursive: true, force: true });
  }
};

await main();
