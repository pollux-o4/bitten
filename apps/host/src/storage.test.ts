import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDirs, readStorage } from './storage.ts';

const put = (root: string, rel: string, bytes: number) => {
  const p = join(root, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, Buffer.alloc(bytes));
};
const preset = { id: 'm', label: 'M', unet: 'a/u.st', clip: 'c.st', vae: 'v.st' };

describe('HOST-003 모델 용량', () => {
  it('host_003_sizes: ComfyUI 폴더 이름 규칙으로 파일을 찾아 크기를 더하고, 없는 파일을 센다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bitten-storage-'));
    put(root, 'diffusion_models/a/u.st', 300);
    put(root, 'clip/c.st', 20);
    const s = await readStorage({ gpu: root }, [preset], { gpu: 'GPU' });
    expect(s.models).toEqual([{ id: 'm', label: 'M', bytes: 320, missing: 1 }]);
    expect(s.disks).toHaveLength(1);
    expect(s.disks[0]).toMatchObject({ engine: 'gpu', label: 'GPU' });
    expect(s.disks[0]?.total).toBeGreaterThan(s.disks[0]?.free ?? Infinity);
  });

  it('host_003_other_engine: 첫 엔진에 없으면 다음 엔진 폴더에서 찾는다, 없는 폴더는 디스크에서 빠진다', async () => {
    const a = mkdtempSync(join(tmpdir(), 'bitten-a-'));
    const b = mkdtempSync(join(tmpdir(), 'bitten-b-'));
    put(b, 'vae/v.st', 7);
    const s = await readStorage({ a, b, gone: join(a, 'nope') }, [preset], {});
    expect(s.models[0]).toMatchObject({ bytes: 7, missing: 2 });
    expect(s.disks.map((d) => d.engine)).toEqual(['a']); // 임시 폴더 둘은 같은 디스크
  });

  it('host_003_same_disk: 같은 디스크의 엔진들은 한 칸으로 합치고 라벨을 잇는다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bitten-same-'));
    const other = mkdtempSync(join(tmpdir(), 'bitten-same2-'));
    const s = await readStorage({ a: root, b: other }, [], { a: 'AMD', b: 'NVIDIA' });
    expect(s.disks).toHaveLength(1);
    expect(s.disks[0]).toMatchObject({ engine: 'a', label: 'AMD · NVIDIA' });
  });

  it('host_003_env: engine=dir 목록을 읽는다', () => {
    expect(parseDirs(' amd=/x , nvidia=/y,')).toEqual({ amd: '/x', nvidia: '/y' });
    expect(parseDirs(undefined)).toEqual({});
  });
});
