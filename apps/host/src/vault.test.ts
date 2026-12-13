import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createFileStore, createMemoryStore } from './store.ts';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FAKE_PNG = Buffer.concat([PNG_SIG, Buffer.from('fake-png-payload-1234567890')]);

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

async function startApp(opts: { storeDir?: string; vaultDir?: string; now?: () => number } = {}) {
  const store = opts.storeDir ? createFileStore(opts.storeDir) : createMemoryStore();
  const app = createApp({
    engines: createEngineRegistry(),
    store,
    ...(opts.vaultDir ? { vaultDir: opts.vaultDir } : {}),
    ...(opts.now ? { now: opts.now } : {}),
  });
  await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
  const port = (app.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  cleanups.push(() => {
    app.close();
    try {
      store.close();
    } catch {
      // already closed
    }
  });
  return { base, store, app };
}

async function seedAsset(store: ReturnType<typeof createMemoryStore>, id = 'asset-1') {
  await store.saveImage(id, new Uint8Array(FAKE_PNG));
  store.assets.put({
    id,
    jobId: 'job-1',
    createdAt: 1000,
    width: 64,
    height: 64,
    prompt: 'test',
    model: 'm',
    seed: 1,
    favorite: false,
    location: 'library',
  });
}

describe('GAL-003 비밀 폴더', () => {
  it('gal_003_no_plaintext_stored: PIN·복구 비밀번호 평문이 SQLite에 저장되지 않는다', async () => {
    const { base, store } = await startApp();
    const res = await fetch(`${base}/api/vault/pin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234', recovery: '654321', acknowledged: true }),
    });
    expect(res.status).toBe(204);

    const doc = store.vault.get('config');
    expect(doc).toBeDefined();
    const raw = JSON.stringify(doc);
    expect(raw).not.toContain('1234');
    expect(raw).not.toContain('654321');
  });

  it('gal_003_encrypted_file_has_no_png_signature: vault 파일에 원본 PNG 서명이 없다', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-vault-'));
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
    const vaultDir = join(dir, 'vault');
    const { base, store } = await startApp({ storeDir: dir, vaultDir });
    await seedAsset(store, 'img-1');

    await fetch(`${base}/api/vault/pin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234', recovery: '654321', acknowledged: true }),
    });
    const unlock = await fetch(`${base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234' }),
    });
    const cookie = unlock.headers.get('set-cookie')?.split(';')[0] ?? '';

    const move = await fetch(`${base}/api/vault/entries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ ids: ['img-1'] }),
    });
    expect(move.status).toBe(204);

    const encBytes = readFileSync(join(vaultDir, 'img-1.bin'));
    expect(encBytes.includes(PNG_SIG)).toBe(false);
  });

  it('gal_003_wrong_pin_rate_limit_persists_across_restart: 틀린 PIN 거부·시도 제한·재시작 후 유지', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'bitten-vault-rl-'));
    cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
    const t = 10_000;
    const first = await startApp({ storeDir: dir, now: () => t });

    await fetch(`${first.base}/api/vault/pin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234', recovery: '654321', acknowledged: true }),
    });

    for (let i = 0; i < 2; i++) {
      const r = await fetch(`${first.base}/api/vault/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin: '0000' }),
      });
      expect(r.status).toBe(401);
    }
    const r3 = await fetch(`${first.base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '0000' }),
    });
    expect(r3.status).toBe(429);

    first.app.close();
    first.store.close();

    // 재시작 후에도 시도 제한이 유지된다.
    const second = await startApp({ storeDir: dir, now: () => t });
    const status = await (await fetch(`${second.base}/api/vault`)).json();
    expect(status.retryAt).toBeGreaterThan(t);
    const r4 = await fetch(`${second.base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234' }),
    });
    expect(r4.status).toBe(429);
  });

  it('gal_003_reset_pin_with_recovery_opens_same_photo: 복구로 PIN 재설정 후 같은 사진이 열린다', async () => {
    const { base, store } = await startApp();
    await seedAsset(store, 'img-2');

    await fetch(`${base}/api/vault/pin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234', recovery: '654321', acknowledged: true }),
    });
    const u1 = await fetch(`${base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234' }),
    });
    const c1 = u1.headers.get('set-cookie')?.split(';')[0] ?? '';
    await fetch(`${base}/api/vault/entries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: c1 },
      body: JSON.stringify({ ids: ['img-2'] }),
    });

    const reset = await fetch(`${base}/api/vault/pin-resets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ recovery: '654321', pin: '9999' }),
    });
    expect(reset.status).toBe(204);

    const u2 = await fetch(`${base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '9999' }),
    });
    expect(u2.status).toBe(204);
    const c2 = u2.headers.get('set-cookie')?.split(';')[0] ?? '';

    const fileRes = await fetch(`${base}/api/assets/img-2/file`, { headers: { cookie: c2 } });
    expect(fileRes.status).toBe(200);
    expect(Buffer.from(await fileRes.arrayBuffer())).toEqual(FAKE_PNG);
  });

  it('gal_003_session_a_unlock_does_not_unlock_session_b: 세션 A 해제가 세션 B를 열지 않는다', async () => {
    const { base, store } = await startApp();
    await seedAsset(store, 'img-3');
    await fetch(`${base}/api/vault/pin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234', recovery: '654321', acknowledged: true }),
    });
    const uA = await fetch(`${base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234' }),
    });
    const cookieA = uA.headers.get('set-cookie')?.split(';')[0] ?? '';

    await fetch(`${base}/api/vault/entries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookieA },
      body: JSON.stringify({ ids: ['img-3'] }),
    });

    expect((await fetch(`${base}/api/assets?location=vault`, { headers: { cookie: cookieA } })).status).toBe(200);
    expect((await fetch(`${base}/api/assets?location=vault`)).status).toBe(404);
  });

  it('gal_003_locked_blocks_list_file_and_mcp: 잠긴 상태에서 목록·파일·MCP 노출이 0이다', async () => {
    const { base, store } = await startApp();
    await seedAsset(store, 'img-4');
    await fetch(`${base}/api/vault/pin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234', recovery: '654321', acknowledged: true }),
    });
    const u = await fetch(`${base}/api/vault/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: '1234' }),
    });
    const cookie = u.headers.get('set-cookie')?.split(';')[0] ?? '';
    await fetch(`${base}/api/vault/entries`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ ids: ['img-4'] }),
    });

    // 잠긴 세션(쿠키 없음)으로 정문 경로 전부 거부
    const libList = await (await fetch(`${base}/api/assets?location=library`)).json();
    expect(libList).toEqual([]);
    expect((await fetch(`${base}/api/assets?location=vault`)).status).toBe(404);
    expect((await fetch(`${base}/api/assets/img-4/file`)).status).toBe(404);
    // core_ 파일 응답은 immutable 캐시가 아니다(위치가 바뀌면 다시 물어야 한다)
    const unlockedFile = await fetch(`${base}/api/assets/img-4/file`, { headers: { cookie } });
    expect(unlockedFile.headers.get('cache-control') ?? '').not.toContain('immutable');
    // 수정·휴지통·복구도 잠긴 항목을 움직이거나 바꾸지 못한다
    const patch = await fetch(`${base}/api/assets/img-4`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'x' }),
    });
    expect(patch.status).toBe(404);
    for (const op of ['trash', 'restore']) {
      await fetch(`${base}/api/assets/${op}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ids: ['img-4'] }),
      });
    }
    expect(store.assets.get('img-4')?.location).toBe('vault');
    expect(store.assets.get('img-4')?.name).toBeUndefined();
    // MCP assets_list가 쓰는 경로(쿠키 없음)에도 없다
    const mcpView = (await (await fetch(`${base}/api/assets`)).json()) as Array<{ id: string }>;
    expect(mcpView.some((a) => a.id === 'img-4')).toBe(false);
    // 생성 입력으로도 못 쓴다(평문 파일 없음)
    const { loadInput } = await import('./jobs/input.ts');
    await expect(loadInput(store, { asset: 'img-4' })).rejects.toThrow();
  });
});

describe('GAL-003 비밀 폴더 이동의 크래시 안전', () => {
  it('gal_003_vault_move_crash_recovers: 암호문 쓰기 후 확정 전 중단돼도 재시작 복구로 사진이 비밀 폴더에서 열린다', async () => {
    const { createAssetService } = await import('./assets.ts');
    const { createVaultService } = await import('./vault.ts');
    const store = createMemoryStore();
    await seedAsset(store, 'v1');
    const vault = createVaultService({ store });
    vault.setup('1234', '123456');
    const req = { headers: { cookie: vault.unlock('1234').cookie.split(';')[0] } } as never;
    const assets = createAssetService({ store, vault });

    await expect(
      assets.relocate(['v1'], 'vault', {
        targetStore: vault.plain(req),
        onBeforeCommit: () => {
          throw new Error('crash');
        },
      }),
    ).rejects.toThrow('crash');
    expect(store.assets.get('v1')?.location).toBe('library');

    await assets.recoverPending();
    expect(store.assets.get('v1')?.location).toBe('vault');
    expect(await store.readImage('v1')).toBeNull();
    const cipher = await vault.blobs.get('v1');
    expect(
      Buffer.from(cipher ?? [])
        .subarray(0, 8)
        .equals(PNG_SIG),
    ).toBe(false);
    expect(Buffer.from((await assets.file('v1', req)).bytes).equals(FAKE_PNG)).toBe(true);
  });
});
