// 실제 네트워크 스모크(승인 후 수동): BITTEN_SMOKE_DOWNLOAD=1 일 때만. 공식 Z-Image VAE(약 320MB)를 임시 폴더로 받는다.
import { mkdtemp, open, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createModelDownloads } from './model-download.ts';
import { createNodeSpaceProbe } from './space.ts';

const URL_VAE = 'https://huggingface.co/Comfy-Org/z_image_turbo/resolve/main/split_files/vae/ae.safetensors';

describe.skipIf(process.env.BITTEN_SMOKE_DOWNLOAD !== '1')('모델 받기 실제 스모크', () => {
  it('wf_002_smoke_official_zimage_vae_downloads_valid_safetensors', { timeout: 900_000 }, async () => {
    const dir = await mkdtemp(join(tmpdir(), 'bitten-smoke-vae-'));
    try {
      const d = createModelDownloads({ probe: createNodeSpaceProbe(dir), folderOf: async () => dir });
      const s = await d.start('smoke', { name: 'ae.safetensors', url: URL_VAE, directory: 'vae' });
      while (s.status === 'running') await new Promise((r) => setTimeout(r, 1000));
      expect(s.status).toBe('done');
      expect(await readdir(dir)).toEqual(['ae.safetensors']);
      const file = join(dir, 'ae.safetensors');
      expect((await stat(file)).size).toBe(s.total);
      // safetensors 머리를 읽어 VAE 디코더 텐서가 있는지 본다
      const fh = await open(file);
      const len = Buffer.alloc(8);
      await fh.read(len, 0, 8, 0);
      const n = Number(len.readBigUInt64LE());
      const head = Buffer.alloc(n);
      await fh.read(head, 0, n, 8);
      await fh.close();
      const keys = Object.keys(JSON.parse(head.toString('utf8')));
      expect(keys.some((k) => k.startsWith('decoder.'))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
