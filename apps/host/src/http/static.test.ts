import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import { createEngineRegistry } from '../engine-registry.ts';
import { createMemoryStore } from '../store.ts';

const webDir = mkdtempSync(join(tmpdir(), 'bitten-web-'));
mkdirSync(join(webDir, 'assets'), { recursive: true });
writeFileSync(join(webDir, 'index.html'), '<!doctype html><html><body>SPA</body></html>');
writeFileSync(join(webDir, 'assets', 'app.js'), 'console.log("ok");');
writeFileSync(join(webDir, 'favicon.ico'), 'ico');

const app = createApp({
  engines: createEngineRegistry([createFakeComfy('amd')]),
  store: createMemoryStore(),
  webDir,
}).listen(0, '127.0.0.1');

afterAll(() => {
  app.close();
  rmSync(webDir, { recursive: true, force: true });
});

const url = (path: string) => `http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`;

describe('host_spa_fallback', () => {
  it('serves index.html for History API SPA routes', async () => {
    for (const path of [
      '/',
      '/gallery',
      '/gallery/posts/p1',
      '/gallery/authors/a1',
      '/gallery/messages/m1',
      '/gallery/activity',
      '/workflows/wf1',
    ]) {
      const res = await fetch(url(path), { headers: { accept: 'text/html' } });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(await res.text()).toContain('SPA');
    }
  });

  it('preserves 404 for /api/* and excluded prefixes', async () => {
    expect((await fetch(url('/api/nope'))).status).toBe(404);
    expect((await fetch(url('/api/health'), { method: 'POST' })).status).toBe(404);
    expect((await fetch(url('/__kept/anything'))).status).toBe(404);
    expect((await fetch(url('/comfy/view'))).status).toBe(404);
    expect((await fetch(url('/assets/unknown'))).status).toBe(404);
    expect((await fetch(url('/gallery'), { headers: { accept: 'application/json' } })).status).toBe(404);
  });

  it('serves existing static assets and returns 404 for missing files with extensions', async () => {
    const jsRes = await fetch(url('/assets/app.js'));
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get('content-type')).toContain('application/javascript');
    expect(await jsRes.text()).toBe('console.log("ok");');

    const icoRes = await fetch(url('/favicon.ico'));
    expect(icoRes.status).toBe(200);

    expect((await fetch(url('/assets/missing.js'))).status).toBe(404);
    expect((await fetch(url('/missing.css'))).status).toBe(404);
  });
  it('relay_001_remote_guest_gets_shell_but_not_api', async () => {
    const remote = { 'x-forwarded-for': 'relay' };
    expect((await fetch(url('/'), { headers: remote })).status).toBe(200);
    expect((await fetch(url('/assets/app.js'), { headers: remote })).status).toBe(200);
    expect((await fetch(url('/api/storage'), { headers: remote })).status).toBe(401);
  });
});
