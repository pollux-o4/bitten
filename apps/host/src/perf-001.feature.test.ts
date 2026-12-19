import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { afterAll, expect } from 'vitest';
import { decodeFrame, encodeFrame, type RelayFrame } from '../../../packages/contracts/src/relay.ts';
import { compressionFor } from './http/compress.ts';
import { createRelayClient } from './relay-forward.ts';
import { createMemoryStore } from './store.ts';
import { closeTestHosts, startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/PERF-001.feature');
const dir = mkdtempSync(join(tmpdir(), 'bitten-perf-'));
const JS = `export const words = ${JSON.stringify(Array.from({ length: 400 }, (_, i) => `word-${i}`))};\n`;
const FONT = Buffer.alloc(4096, 7);
mkdirSync(join(dir, 'assets'));
writeFileSync(join(dir, 'index.html'), `<!doctype html><title>b</title>${'<p>x</p>'.repeat(300)}`);
writeFileSync(join(dir, 'assets', 'app.js'), JS);
writeFileSync(join(dir, 'assets', 'font.woff2'), FONT);
/** /api/assets가 1KB를 넘도록 자산 40장을 심은 host. */
async function seededHost() {
  const store = createMemoryStore();
  for (let i = 0; i < 40; i++) {
    await store.assets.put({
      id: `a${i}`,
      jobId: `j${i}`,
      prompt: `prompt ${i}`,
      model: 'm',
      width: 512,
      height: 512,
      seed: i,
      createdAt: i,
      favorite: false,
      location: 'library',
    });
  }
  return startTestHost({ webDir: dir }, store);
}
afterAll(() => {
  closeTestHosts();
  rmSync(dir, { recursive: true, force: true });
});

interface Got {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}
/** fetch는 압축을 몰래 풀어 버려서 node:http로 날것을 받는다. */
function get(base: string, path: string, accept: string): Promise<Got> {
  return new Promise((ok, fail) => {
    const req = request(`${base}${path}`, { headers: { 'accept-encoding': accept, accept: '*/*' } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => ok({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('error', fail);
    req.end();
  });
}
const decode = (g: Got) =>
  g.headers['content-encoding'] === 'br'
    ? brotliDecompressSync(g.body)
    : g.headers['content-encoding'] === 'gzip'
      ? gunzipSync(g.body)
      : g.body;

describeFeature(feature, ({ Scenario, ScenarioOutline }) => {
  ScenarioOutline('글 형식 응답은 받는 쪽이 아는 방식으로 압축된다', ({ Given, When, Then }, ex) => {
    let base = '';
    let got: Got;
    Given('웹 산출물을 내는 host', async () => {
      base = (await seededHost()).base;
    });
    When('"<경로>"를 accept-encoding "<받기>"로 요청하면', async () => {
      got = await get(base, ex.경로, ex.받기);
      expect(got.status).toBe(200);
    });
    Then('content-encoding은 "<압축>"이고 풀면 원본과 같다', async () => {
      const want = ex.압축 === '없음' ? undefined : ex.압축;
      expect(got.headers['content-encoding']).toBe(want);
      const plain = decode(got);
      if (ex.경로 === '/assets/app.js') expect(plain.toString()).toBe(JS);
      else if (ex.경로 === '/assets/font.woff2') expect(plain.equals(FONT)).toBe(true);
      else expect(Array.isArray(JSON.parse(plain.toString()))).toBe(true);
    });
  });

  Scenario('해시 이름 산출물은 오래 캐시하고 셸은 매번 확인한다', ({ Given, When, Then }) => {
    let base = '';
    let asset: Got;
    let shell: Got;
    Given('웹 산출물을 내는 host', async () => {
      base = (await startTestHost({ webDir: dir })).base;
    });
    When('"/assets/app.js"와 "/"를 요청하면', async () => {
      asset = await get(base, '/assets/app.js', 'gzip');
      shell = await get(base, '/', 'gzip');
    });
    Then('산출물은 immutable 캐시이고 셸은 no-cache다', () => {
      expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      expect(shell.headers['cache-control']).toBe('no-cache');
      expect(asset.headers.vary).toBe('accept-encoding');
    });
  });

  Scenario('POST 응답은 압축하지 않는다', ({ Given, When, Then }) => {
    let picked: ReturnType<typeof compressionFor>;
    Given('웹 산출물을 내는 host', () => undefined);
    When('큰 JSON을 돌려주는 POST를 accept-encoding "br"로 요청하면', () => {
      picked = compressionFor({ method: 'POST', acceptEncoding: 'br', type: 'application/json', size: 1 << 20 });
    });
    Then('content-encoding이 없다', () => {
      expect(picked).toBeUndefined();
    });
  });

  Scenario('중계 전달은 압축 없이 받아 머리에 압축 표시를 남기지 않는다', ({ Given, When, Then }) => {
    let res: Extract<RelayFrame, { t: 'res' }> | undefined;
    let send: (frame: RelayFrame) => void = () => undefined;
    Given('압축을 켠 host 앞의 중계 전달', async () => {
      const host = await startTestHost({ webDir: dir });
      let handler: (b: Uint8Array) => void = () => undefined;
      createRelayClient(
        {
          send: (b) => {
            const f = decodeFrame(b);
            if ('t' in f && f.t === 'res') res = f;
          },
          onMessage: (h) => {
            handler = h;
            return () => undefined;
          },
        },
        { targetOrigin: host.base },
      );
      send = (frame) => handler(encodeFrame(frame));
    });
    When('휴대폰이 "br" 받기로 산출물을 요청하면', async () => {
      send({ t: 'req', id: 1, method: 'GET', path: '/assets/app.js', headers: [['accept-encoding', 'br']] });
      await expect.poll(() => res).toBeDefined();
    });
    Then('중계 응답 본문은 원본이고 content-encoding 머리가 없다', () => {
      expect(Buffer.from(res?.body ?? []).toString()).toBe(JS);
      expect(res?.headers.some(([n]) => n.toLowerCase() === 'content-encoding')).toBe(false);
    });
  });

  Scenario('목록 응답은 내부 필드와 기본값을 생략한다', ({ Given, When, Then }) => {
    let base = '';
    let assets: Array<Record<string, unknown>> = [];
    let jobs: Array<Record<string, unknown>> = [];
    Given('자산과 작업이 있는 host', async () => {
      const store = createMemoryStore();
      await store.assets.put({
        id: 'a-perf',
        jobId: 'j-perf',
        prompt: 'p',
        model: 'm',
        width: 512,
        height: 512,
        seed: 1,
        createdAt: 1,
        favorite: false,
        location: 'library',
      });
      store.saveJob({
        id: 'j-perf',
        promptId: 'pid',
        prompt: 'p',
        model: 'm',
        aspect: '1:1',
        width: 512,
        height: 512,
        seed: 1,
        engine: 'fake',
        status: 'done',
        progress: 1,
        assetIds: ['a-perf'],
        createdAt: 1,
        startedAt: 2,
        finishedAt: 3,
      });
      base = (await startTestHost({ webDir: dir }, store)).base;
    });
    When('"/api/assets"와 "/api/jobs"를 요청하면', async () => {
      assets = (await (await fetch(`${base}/api/assets`)).json()) as Array<Record<string, unknown>>;
      jobs = (await (await fetch(`${base}/api/jobs`)).json()) as Array<Record<string, unknown>>;
    });
    Then('자산 목록에는 jobId와 기본 favorite·location이 없고 작업 목록에는 내부 시각 필드가 없다', () => {
      expect(assets[0]).toBeDefined();
      expect(assets[0]).not.toHaveProperty('jobId');
      expect(assets[0]).not.toHaveProperty('favorite');
      expect(assets[0]).not.toHaveProperty('location');
      expect(jobs[0]).toBeDefined();
      expect(jobs[0]).not.toHaveProperty('startedAt');
      expect(jobs[0]).not.toHaveProperty('finishedAt');
    });
  });
});
