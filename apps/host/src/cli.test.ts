import { mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import type { ComfyPort } from '@bitten/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.ts';
import { runCli } from './cli.ts';
import { createEngineRegistry } from './engine-registry.ts';
import { createMemoryStore } from './store.ts';

vi.mock('@bitten/domain', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@bitten/domain')>();
  if (typeof (mod as { readWorkflowFile?: unknown }).readWorkflowFile === 'function') return mod;
  return {
    ...mod,
    readWorkflowFile: (name: string, bytes: Uint8Array) => {
      if (!name.toLowerCase().endsWith('.json')) return undefined;
      try {
        return { prompt: JSON.parse(Buffer.from(bytes).toString('utf8')) };
      } catch {
        return undefined;
      }
    },
  };
});

function fakeEngine(id = 'a'): ComfyPort {
  const base = createFakeComfy(id);
  const files = new Map<string, { data: unknown; modified: number }>();
  return {
    ...base,
    workflowFiles: async () => [...files.entries()].map(([path, { modified }]) => ({ path, size: 10, modified })),
    readWorkflow: async (path) => {
      const f = files.get(path);
      if (!f) throw new Error(`not found: ${path}`);
      return f.data;
    },
    writeWorkflow: async (path, data, overwrite) => {
      if (!overwrite && files.has(path)) throw new Error('exists');
      files.set(path, { data, modified: 100 });
    },
    moveWorkflow: async (from, to) => {
      const f = files.get(from);
      if (!f) throw new Error(`not found: ${from}`);
      if (files.has(to)) throw new Error('exists');
      files.delete(from);
      files.set(to, f);
    },
    removeWorkflow: async (path) => {
      if (!files.delete(path)) throw new Error(`not found: ${path}`);
    },
    interpret: async (wf) => ({ prompt: wf as never, notes: [], widgets: {}, shape: [], special: [] }),
  };
}

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

describe('CUS-001 CLI', () => {
  it('cus_001_cli 가져오기 → 커스텀 추가 → 토글 → 실행을 화면 없이 한다', async () => {
    const server = createApp({ engines: createEngineRegistry([fakeEngine('a')]), store: createMemoryStore() });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    servers.push(server);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const cli = (...a: string[]) => runCli(a, { fetch, base }) as Promise<Record<string, unknown>>;
    const dir = await mkdtemp(join(tmpdir(), 'bitten-cli-'));
    const file = join(dir, 'portrait.json');
    await writeFile(
      file,
      JSON.stringify({
        '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: 'a' } },
        '8': { class_type: 'KSampler', inputs: { seed: 1, steps: 8, cfg: 1 } },
      }),
    );

    const wf = await cli('workflow', 'import', file);
    expect(wf.name).toBe('portrait');
    const c = await cli('custom', 'add', String(wf.id), '--name', '빠른', '--expose', '5.text,8.steps');
    const narrowed = await cli('custom', 'set', String(c.id), '--expose', '5.text', '--set', '8.steps=4');
    expect(narrowed).toMatchObject({ exposed: ['5.text'], values: { '8.steps': 4 } });
    const jobs = (await cli('custom', 'run', String(c.id), '--set', '5.text="개"')) as unknown as { custom: string }[];
    expect(jobs[0]?.custom).toBe(c.id);
    await expect(cli('custom', 'run', String(c.id), '--set', '8.cfg=2')).rejects.toThrow('not exposed');
  });
});
