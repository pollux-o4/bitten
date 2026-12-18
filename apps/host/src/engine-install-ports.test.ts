import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNodeInstallPorts } from './engine-install-ports.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';
import { ZipBuilder } from './zip.ts';

const dirs: string[] = [];
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), 'bitten-inst-'));
  dirs.push(d);
  return d;
};

afterEach(() => {
  vi.unstubAllGlobals();
  while (dirs.length) {
    const d = dirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

function makePorts(engineUrl?: string) {
  const store = createMemoryStore();
  const engines = createEngineRegistry([]);
  const ports = createNodeInstallPorts({
    store,
    engines,
    createEngine: (cfg) => createFakeComfy(cfg.id),
    now: () => 1234,
    ...(engineUrl !== undefined ? { engineUrl } : {}),
  });
  return { ports, store, engines };
}

describe('host_007_engine_install_ports', () => {
  it('host_007_download_streams_bytes_and_computes_sha256_and_handles_http_error', async () => {
    const { ports } = makePorts();
    const payload = new Uint8Array([1, 2, 3, 4, 5]);
    const expectedHash = createHash('sha256').update(payload).digest('hex');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(payload, { status: 200 })),
    );

    const progress: number[] = [];
    const dl = await ports.download('https://example.invalid/engine.zip', (n) => progress.push(n));
    if (typeof dl !== 'object' || dl instanceof Uint8Array || typeof dl.file !== 'string')
      throw new Error('expected file artifact');
    expect(dl.file.endsWith('.zip')).toBe(true);
    expect(dl.sha256).toBe(expectedHash);
    expect(progress.at(-1)).toBe(5);
    expect(await ports.sha256(dl.file)).toBe(expectedHash);
    expect(await ports.sha256(payload)).toBe(expectedHash);
    rmSync(dl.file, { force: true });

    // Non-ok response throws
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 502 })),
    );
    await expect(ports.download('https://example.invalid/fail.bin', () => {})).rejects.toThrow('download failed: 502');
  });

  it('host_007_freeBytes_walks_up_to_existing_parent', async () => {
    const { ports } = makePorts();
    const dir = join(tempDir(), 'does', 'not', 'exist');
    const free = await ports.freeBytes(dir);
    expect(free).toBeGreaterThan(0);
  });

  it('host_007_extract_unpacks_zip_and_rejects_bad_format_and_zip_slip', async () => {
    const { ports } = makePorts();
    const outDir = join(tempDir(), 'out');

    // Valid zip bytes with directory entry and file entry
    const goodZip = new ZipBuilder()
      .add('sub/', new Uint8Array())
      .add('sub/hello.txt', new TextEncoder().encode('world'))
      .build();
    await ports.extract(goodZip, outDir);
    expect(readFileSync(join(outDir, 'sub/hello.txt'), 'utf8')).toBe('world');

    // Valid zip file path
    const zipPath = join(tempDir(), 'ok.zip');
    writeFileSync(zipPath, goodZip);
    const outDir2 = join(tempDir(), 'out2');
    await ports.extract(zipPath, outDir2);
    expect(readFileSync(join(outDir2, 'sub/hello.txt'), 'utf8')).toBe('world');

    // Non-.zip extension rejected
    await expect(ports.extract('/tmp/archive.tar.gz', outDir)).rejects.toThrow('unsupported archive format');

    // Non-zip magic bytes rejected
    await expect(ports.extract(new Uint8Array([0, 1, 2, 3]), outDir)).rejects.toThrow('unsupported archive format');

    // Path traversal (zip slip) rejected
    const badZip = new ZipBuilder().add('../escape.txt', new TextEncoder().encode('nope')).build();
    await expect(ports.extract(badZip, outDir)).rejects.toThrow('unsafe zip entry path');
  });

  it('host_007_register_persists_engine_and_puts_in_registry', async () => {
    const { ports, store, engines } = makePorts('http://127.0.0.1:8188');
    await ports.register('/tmp/comfy');
    const saved = store.engines.list();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ label: 'ComfyUI', url: 'http://127.0.0.1:8188', createdAt: 1234 });
    expect(engines.list()).toHaveLength(1);
  });
});
