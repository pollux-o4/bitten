import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const ROOT = resolve(new URL('../..', import.meta.url).pathname);

export const freePort = (): Promise<number> =>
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

export const waitForUrl = async (url: string, timeoutMs = 30_000): Promise<void> => {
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

export async function withServers<T>(
  prefix: string,
  run: (ctx: { webUrl: string; hostUrl: string }) => Promise<T>,
): Promise<T> {
  const dataDir = mkdtempSync(join(tmpdir(), prefix));
  const [hostPort, fakeComfyPort] = await Promise.all([freePort(), freePort()]);
  const hostUrl = `http://127.0.0.1:${hostPort}`;
  const webUrl = hostUrl;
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
          // 실제 배포처럼 host가 웹 산출물을 직접 냄(압축·캐시 머리 포함)
          BITTEN_WEB_DIR: resolve(ROOT, 'apps/web/dist'),
        },
      }),
    );
    await waitForUrl(`${hostUrl}/api/health`);

    return await run({ webUrl, hostUrl });
  } finally {
    await Promise.all(procs.map(killTree));
    rmSync(dataDir, { recursive: true, force: true });
  }
}

/** 가짜 엔진으로 실제 실행 경로를 거쳐 그림 count장을 만든다. */
export const seedAssets = async (hostUrl: string, count: number): Promise<number> => {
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
