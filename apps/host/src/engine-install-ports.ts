import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, statfs, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import type { ComfyPort } from '@bitten/domain';
import type { InstallPorts } from './engine-install.ts';
import type { EngineRegistry } from './engine-registry.ts';
import type { EngineRecord, Store } from './store.ts';
import { readZip } from './zip.ts';

export interface NodeInstallPortsOpts {
  store: Store;
  engines: EngineRegistry;
  createEngine: (cfg: { id: string; label: string; url: string }) => ComfyPort;
  now: () => number;
  engineUrl?: string;
}

function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

async function loadZipBytes(file: Uint8Array | string): Promise<Uint8Array> {
  if (typeof file === 'string' && !file.toLowerCase().endsWith('.zip')) {
    throw new Error('unsupported archive format: only .zip is supported');
  }
  const bytes = typeof file === 'string' ? new Uint8Array(await readFile(file)) : file;
  if (!isZipBytes(bytes)) {
    throw new Error('unsupported archive format: only .zip is supported');
  }
  return bytes;
}

async function nearestExistingDir(target: string): Promise<string> {
  let cur = resolve(target);
  while (true) {
    try {
      await statfs(cur);
      return cur;
    } catch {
      const parent = dirname(cur);
      if (parent === cur) return cur;
      cur = parent;
    }
  }
}

export function createNodeInstallPorts(opts: NodeInstallPortsOpts): InstallPorts {
  return {
    async download(url, onBytes) {
      const res = await fetch(url);
      if (!res.ok || !res.body) {
        throw new Error(`download failed: ${res.status}`);
      }
      const dir = await mkdtemp(join(tmpdir(), 'bitten-engine-dl-'));
      const ext = url.toLowerCase().endsWith('.zip') ? '.zip' : '.bin';
      const filePath = join(dir, `archive${ext}`);
      const out = createWriteStream(filePath);
      const hash = createHash('sha256');
      let total = 0;
      const reader = res.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          hash.update(value);
          onBytes(total);
          if (!out.write(value)) {
            await new Promise<void>((r) => out.once('drain', r));
          }
        }
      } finally {
        out.end();
        await new Promise<void>((r, rej) => {
          out.once('finish', r);
          out.once('error', rej);
        });
      }
      return { file: filePath, sha256: hash.digest('hex') };
    },

    async sha256(file) {
      const hash = createHash('sha256');
      if (typeof file === 'string') {
        for await (const chunk of createReadStream(file)) {
          hash.update(chunk as Buffer);
        }
      } else {
        hash.update(file);
      }
      return hash.digest('hex');
    },

    async freeBytes(dir) {
      const existing = await nearestExistingDir(dir);
      const st = await statfs(existing);
      return st.bavail * st.bsize;
    },

    async extract(file, dir) {
      const entries = readZip(await loadZipBytes(file));
      const root = resolve(dir);
      await mkdir(root, { recursive: true });
      for (const [name, data] of entries) {
        if (name.endsWith('/')) continue;
        const dest = resolve(root, name);
        if (dest !== root && !dest.startsWith(`${root}${sep}`)) {
          throw new Error(`unsafe zip entry path: ${name}`);
        }
        await mkdir(dirname(dest), { recursive: true });
        await writeFile(dest, data);
      }
    },

    async register(_dir) {
      const id = `eng-${randomUUID().slice(0, 8)}`;
      const label = 'ComfyUI';
      const url = opts.engineUrl ?? '';
      const record: EngineRecord = { id, label, url, createdAt: opts.now() };
      opts.store.engines.save(record);
      opts.engines.put(opts.createEngine({ id, label, url }));
    },
  };
}
