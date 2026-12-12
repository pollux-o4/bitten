import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeComfy } from '@bitten/comfy';
import { describe, expect, it } from 'vitest';
import { type ModelFolders, parseDirs, readStorage, resolveModelFolders } from './storage.ts';

const put = (root: string, rel: string, bytes: number) => {
  const p = join(root, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, Buffer.alloc(bytes));
};
const foldersOf = (root: string): ModelFolders => ({
  diffusion_models: [join(root, 'diffusion_models')],
  unet: [join(root, 'unet')],
  text_encoders: [join(root, 'text_encoders')],
  clip: [join(root, 'clip')],
  vae: [join(root, 'vae')],
});

const fake = (id: string, modelFiles: Record<string, readonly string[]>) => createFakeComfy(id, { modelFiles });

describe('HOST-003 모델 용량', () => {
  it('host_003_files: 엔진이 알려 준 모델 파일을 종류별로 보이고, 폴더에서 찾은 크기를 단다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bitten-storage-'));
    put(root, 'diffusion_models/a/u.safetensors', 300);
    put(root, 'vae/v.safetensors', 20);
    const gpu = fake('gpu', { diffusion_models: ['a/u.safetensors'], vae: ['v.safetensors', 'gone.safetensors'] });
    const s = await readStorage([gpu], { gpu: foldersOf(root) }, { gpu: 'GPU' });
    expect(s.models).toEqual([
      { kind: 'diffusion_models', name: 'a/u.safetensors', bytes: 300, engines: ['gpu'] },
      { kind: 'vae', name: 'v.safetensors', bytes: 20, engines: ['gpu'] },
      { kind: 'vae', name: 'gone.safetensors', engines: ['gpu'] }, // 엔진은 보지만 host가 못 읽음: 크기 모름
    ]);
    expect(s).toMatchObject({ unreadable: [], truncated: false });
    expect(s.disks).toHaveLength(1);
    expect(s.disks[0]).toMatchObject({ engine: 'gpu', label: 'GPU' });
    expect(s.disks[0]?.total).toBeGreaterThan(s.disks[0]?.free ?? Infinity);
  });

  it('host_003_shared_file: 두 엔진이 같은 파일을 보면 한 줄로 합치고 엔진을 잇는다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bitten-shared-'));
    put(root, 'vae/v.safetensors', 7);
    const files = { vae: ['v.safetensors'] };
    const s = await readStorage([fake('a', files), fake('b', files)], { a: foldersOf(root), b: foldersOf(root) }, {});
    expect(s.models).toEqual([{ kind: 'vae', name: 'v.safetensors', bytes: 7, engines: ['a', 'b'] }]);
  });

  it('host_003_linked_once: 링크로 두 경로에 보이는 같은 파일은 한 번 세고, 실제 폴더를 루트로 보인다', async () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), 'bitten-link-')));
    const real = join(base, 'nvme');
    put(real, 'loras/l.safetensors', 5);
    mkdirSync(join(base, 'app'), { recursive: true });
    symlinkSync(real, join(base, 'app', 'models'));
    const e = fake('e', { loras: ['l.safetensors'] });
    const dirs = { e: { loras: [join(base, 'app', 'models', 'loras'), join(real, 'loras')] } };
    const s = await readStorage([e], dirs, {});
    expect(s.models).toEqual([{ kind: 'loras', name: 'l.safetensors', bytes: 5, engines: ['e'] }]);
    expect(s.roots).toEqual([{ path: real, disk: expect.any(String), bytes: 5, files: 1 }]);
  });

  it('host_003_alias_kind: 옛 별칭 종류(clip)가 같은 파일을 알려 주면 실제 종류(text_encoders) 한 줄로 합친다', async () => {
    const root = mkdtempSync(join(tmpdir(), 'bitten-alias-'));
    put(root, 'text_encoders/t5.safetensors', 9);
    mkdirSync(join(root, 'clip'), { recursive: true });
    const e = fake('e', { clip: ['t5.safetensors'], text_encoders: ['t5.safetensors'] });
    const s = await readStorage(
      [e],
      { e: { clip: [join(root, 'clip')], text_encoders: [join(root, 'text_encoders')] } },
      {},
    );
    expect(s.models).toEqual([{ kind: 'text_encoders', name: 't5.safetensors', bytes: 9, engines: ['e'] }]);
  });

  it('host_003_not_models: 모델 확장자가 아닌 파일(custom_nodes 소스 등)은 뺀다', async () => {
    const e = fake('e', { custom_nodes: ['X/README.md', 'X/node.py'], loras: ['style.safetensors', 'notes.txt'] });
    const s = await readStorage([e], { e: { custom_nodes: ['/n'], loras: ['/l'] } }, {});
    expect(s.models.map((m) => m.name)).toEqual(['style.safetensors']);
  });

  it('host_003_unreadable: 목록을 주지 않는 엔진은 unreadable, 폴더를 모르면 표준 종류로 묻는다', async () => {
    const down = {
      ...fake('down', {}),
      modelFiles: async () => {
        throw new Error('offline');
      },
    };
    const remote = fake('remote', { loras: ['far.safetensors'] }); // 폴더 정보 없음(다른 기기)
    const s = await readStorage([down, remote], {}, {});
    expect(s.unreadable).toEqual(['down']);
    expect(s.models).toEqual([{ kind: 'loras', name: 'far.safetensors', engines: ['remote'] }]);
  });

  it('host_003_env: engine=dir 목록을 읽는다', () => {
    expect(parseDirs(' amd=/x=1 , nvidia=/y,')).toEqual({ amd: '/x=1', nvidia: '/y' });
    expect(parseDirs(undefined)).toEqual({});
  });

  it('host_003_resolve_model_folders: override 우선, 없으면 엔진 folderPaths, 실패한 엔진은 제외', async () => {
    const a = createFakeComfy('a', { folderPaths: { unet: ['/engine/unet'] } });
    const b = createFakeComfy('b', { folderPaths: { vae: ['/engine/vae'] } });
    const down = {
      ...createFakeComfy('down'),
      folderPaths: async () => {
        throw new Error('offline');
      },
    };
    const resolved = await resolveModelFolders([a, b, down], { a: '/override/a' });
    expect(resolved.a).toMatchObject({
      diffusion_models: [join('/override/a', 'diffusion_models')],
      unet: [join('/override/a', 'unet')],
      loras: [join('/override/a', 'loras')],
    });
    expect(resolved.b).toEqual({ vae: ['/engine/vae'] });
    expect(resolved.down).toBeUndefined();
  });
});
