import { mkdtemp, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from './app.ts';
import { runCli } from './cli.ts';
import { createMemoryStore } from './store.ts';

const servers: Array<{ close: () => void }> = [];
afterEach(() => {
  while (servers.length) servers.pop()?.close();
});

describe('CUS-001 CLI', () => {
  it('cus_001_cli 가져오기 → 커스텀 추가 → 토글 → 실행을 화면 없이 한다', async () => {
    const server = createApp({ engines: [createFakeComfy('a')], store: createMemoryStore() });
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
