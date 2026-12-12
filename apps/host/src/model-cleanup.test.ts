import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { describe, expect, it } from 'vitest';
import { cleanupReport, findDuplicates, moveToTrash, scanFolders, TRASH_DIR } from './model-cleanup.ts';
import type { ModelFolders } from './model-inventory.ts';
import { useTempDirs } from './testing/temp.ts';

const temp = useTempDirs('cleanup');
const put = (root: string, rel: string, data: Buffer | number) => {
  const p = join(root, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, typeof data === 'number' ? Buffer.alloc(data, 7) : data);
};
/** 올바른 safetensors: 8바이트 길이 + JSON 머리 + 본문. */
const safetensors = (body: number) => {
  const head = Buffer.from('{"__metadata__":{}}');
  const len = Buffer.alloc(8);
  len.writeBigUInt64LE(BigInt(head.length));
  return Buffer.concat([len, head, Buffer.alloc(body, 1)]);
};
const foldersOf = (root: string): Record<string, ModelFolders> => ({
  gpu: { checkpoints: [join(root, 'checkpoints')], loras: [join(root, 'loras')] },
});

describe('LIB-001 모델 저장소 정리 제안', () => {
  it('lib_001_duplicate_by_hash: 크기가 같은 파일만 해시하고, 내용이 같은 것만 묶는다', async () => {
    const root = temp.make();
    put(root, 'checkpoints/a.safetensors', safetensors(64));
    put(root, 'loras/copy/a.safetensors', safetensors(64));
    put(root, 'loras/same-size-other.safetensors', Buffer.concat([safetensors(63), Buffer.from([9])]));
    put(root, 'loras/unique.safetensors', safetensors(10));
    const { found } = await scanFolders(foldersOf(root));
    const hashed: string[] = [];
    const groups = await findDuplicates(found, async (p) => {
      hashed.push(p);
      return createHash('sha256').update(readFileSync(p)).digest('hex');
    });
    expect(hashed.some((p) => p.endsWith('unique.safetensors'))).toBe(false); // 크기가 유일하면 읽지 않음
    expect(groups).toHaveLength(1);
    expect(groups[0]?.files.map((f) => `${f.kind}/${f.name}`).sort()).toEqual([
      'checkpoints/a.safetensors',
      'loras/copy/a.safetensors',
    ]);
    expect(groups[0]?.savable).toBe(groups[0]?.files[0]?.bytes);
  });

  it('lib_001_unused_models: 저장된 워크플로가 이름을 쓰지 않는 모델만 고른다', async () => {
    const root = temp.make();
    put(root, 'checkpoints/used.safetensors', safetensors(4));
    put(root, 'loras/sub/style.safetensors', safetensors(5));
    put(root, 'loras/orphan.safetensors', safetensors(6));
    const engine = createFakeComfy('gpu', {
      workflows: {
        'a.json': { '1': { inputs: { ckpt_name: 'used.safetensors' } } },
        'b.json': { nodes: [{ widgets_values: ['sub\\style.safetensors', 1] }] },
      },
    });
    const r = await cleanupReport([engine], foldersOf(root));
    expect(r.unusedKnown).toBe(true);
    expect(r.unused.map((f) => f.name)).toEqual(['orphan.safetensors']);

    // 워크플로를 하나도 못 읽으면 판단하지 않는다
    const blind = await cleanupReport([createFakeComfy('gpu')], foldersOf(root));
    expect(blind).toMatchObject({ unusedKnown: false, unused: [] });
  });

  it('lib_001_broken_files: 크기 0과 머리가 어긋난 safetensors를 깨진 파일로 본다', async () => {
    const root = temp.make();
    put(root, 'checkpoints/ok.safetensors', safetensors(8));
    put(root, 'checkpoints/empty.ckpt', 0);
    put(root, 'loras/cut.safetensors', safetensors(8).subarray(0, 12)); // 머리 길이가 파일보다 김
    const bad = safetensors(4);
    bad.write('xx', 8); // JSON 깨짐
    put(root, 'loras/garbled.safetensors', bad);
    put(root, 'loras/other.pt', 3); // safetensors가 아니면 크기 0만 본다
    const r = await cleanupReport([createFakeComfy('gpu')], foldersOf(root));
    expect(r.broken.map((f) => `${f.kind}/${f.name}`).sort()).toEqual([
      'checkpoints/empty.ckpt',
      'loras/cut.safetensors',
      'loras/garbled.safetensors',
    ]);
  });

  it('lib_001_cleanup_goes_to_trash: 고른 파일만 같은 루트의 휴지통으로 옮기고, 스캔 밖 경로는 거부한다', async () => {
    const root = temp.make();
    put(root, 'loras/sub/x.safetensors', safetensors(3));
    put(root, 'loras/keep.safetensors', safetensors(3));
    const dirs = foldersOf(root);
    const r = await moveToTrash(dirs, { files: [{ kind: 'loras', name: 'sub/x.safetensors' }] }, 0);
    expect(r.moved).toBe(1);
    expect(existsSync(join(root, 'loras/sub/x.safetensors'))).toBe(false);
    expect(existsSync(join(r.trashDirs[0] ?? '', 'loras/sub/x.safetensors'))).toBe(true);
    expect(r.trashDirs[0]?.startsWith(join(root, TRASH_DIR))).toBe(true);
    expect(existsSync(join(root, 'loras/keep.safetensors'))).toBe(true);
    // 휴지통 안 파일은 다시 스캔되지 않는다
    expect((await scanFolders(dirs)).found.map((f) => f.name)).toEqual(['keep.safetensors']);

    for (const name of ['../keep.safetensors', '/etc/passwd', 'missing.safetensors']) {
      await expect(moveToTrash(dirs, { files: [{ kind: 'loras', name }] }, 0)).rejects.toMatchObject({ status: 400 });
    }
    expect(existsSync(join(root, 'loras/keep.safetensors'))).toBe(true);
  });
});
