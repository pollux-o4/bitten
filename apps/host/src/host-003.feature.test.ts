import { mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { type DiskUsage, diskUsage } from '@bitten/contracts';
import { expect } from 'vitest';
import { createAssetService } from './assets.ts';
import { createFileBlobStore } from './blob-store.ts';
import { type Disk, readDisk } from './disk.ts';
import { readStorage, type StorageScan } from './storage.ts';
import { createFileStore } from './store.ts';

// HOST-003 동작 사례의 정본은 features/HOST-003.feature. 시나리오·단계가 어긋나면 이 파일이 실패한다.
const feature = await loadFeature('apps/host/features/HOST-003.feature');
const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));

describeFeature(feature, ({ Scenario }) => {
  Scenario('디스크 수치는 한 곳에서 잰다', ({ Given, When, Then }) => {
    let dir = '';
    let disk: Disk;
    Given('읽을 수 있는 폴더', () => {
      dir = tmp('bitten-disk-');
    });
    When('그 폴더의 디스크를 읽으면', async () => {
      disk = await readDisk(dir);
    });
    Then('장치 번호와 전체 크기가 나오고 남은 공간은 0 이상 전체 이하다', () => {
      expect(typeof disk.dev).toBe('number');
      expect(disk.total).toBeGreaterThan(0);
      expect(disk.free).toBeGreaterThanOrEqual(0);
      expect(disk.free).toBeLessThanOrEqual(disk.total);
    });
  });

  Scenario('같은 디스크의 엔진은 한 칸', ({ Given, When, Then }) => {
    const roots: string[] = [];
    let scan: StorageScan;
    Given('두 엔진의 모델 폴더가 같은 디스크에 있다', () => {
      for (const p of ['bitten-a-', 'bitten-b-']) {
        const r = tmp(p);
        mkdirSync(join(r, 'vae'));
        roots.push(r);
      }
    });
    When('저장소를 읽으면', async () => {
      const [a = '', b = ''] = roots;
      scan = await readStorage(
        [],
        { a: { vae: [join(a, 'vae')] }, b: { vae: [join(b, 'vae')] } },
        { a: 'AMD', b: 'NVIDIA' },
      );
    });
    Then('디스크 칸은 하나이고 라벨은 두 엔진 이름을 잇는다', () => {
      expect(scan.disks).toHaveLength(1);
      expect(scan.disks[0]).toMatchObject({ engine: 'a', label: 'AMD · NVIDIA' });
    });
  });

  Scenario('공간이 모자라면 쓰기 전에 거부', ({ Given, When, Then }) => {
    // 실제 경로: 보관함으로 옮기기(relocate)가 공간 관문을 거친다.
    const store = createFileStore(tmp('bitten-space-'));
    const vaultDir = tmp('bitten-vault-');
    const assets = createAssetService({
      store,
      stores: { vault: createFileBlobStore(vaultDir) },
      spaceProbe: { statfs: async () => ({ total: 1000, free: 500 }) },
    });
    let move: Promise<unknown>;
    Given('남은 공간이 쓰려는 크기보다 작다', async () => {
      await store.assets.put(
        {
          id: 'a1',
          jobId: 'j1',
          name: 'a1.png',
          prompt: 'p',
          model: 'm',
          width: 64,
          height: 64,
          seed: 1,
          createdAt: 1,
          location: 'library',
          favorite: false,
          tags: [],
        },
        new Uint8Array(600),
      );
    });
    When('큰 작업을 시작하면', () => {
      move = assets.relocate(['a1'], 'vault');
    });
    Then('507 space.insufficient로 거부하고 파일은 하나도 생기지 않는다', async () => {
      await expect(move).rejects.toMatchObject({ status: 507, code: 'space.insufficient' });
      expect(readdirSync(vaultDir)).toEqual([]);
      expect(store.assets.get('a1')?.location).toBe('library');
      expect(store.assets.listPending()).toEqual([]);
      store.close();
    });
  });

  Scenario('디스크마다 무엇이 공간을 쓰는지 나눈다', ({ Given, When, Then, And }) => {
    const G = 1e9;
    let input: Parameters<typeof diskUsage>;
    let out: DiskUsage[];
    Given('모델 폴더 두 곳이 서로 다른 디스크에 있고 보관함은 첫 디스크에 있다', () => {
      const disks = [
        { id: '1', name: 'Fanxiang', engine: 'a', label: 'AMD', total: 900 * G, free: 140 * G },
        { id: '2', name: '시스템 디스크', engine: 'b', label: 'NVIDIA', total: 460 * G, free: 80 * G },
      ];
      const roots = [
        { path: '/m/a', disk: '1', bytes: 400 * G, files: 100 },
        { path: '/m/b', disk: '2', bytes: 50 * G, files: 15 },
      ];
      input = [
        { disks, roots },
        { disk: { id: '1', name: 'Fanxiang' }, total: 900 * G, free: 140 * G, used: 10 * G },
      ];
    });
    When('디스크별 사용량을 계산하면', () => {
      out = diskUsage(...input);
    });
    Then('각 모델 폴더는 자기 디스크에만 더해지고 보관함은 첫 디스크에만 더해진다', () => {
      expect(out.map((d) => [d.id, d.models, d.library])).toEqual([
        ['1', 400 * G, 10 * G],
        ['2', 50 * G, 0],
      ]);
      expect(out[1]?.roots.map((r) => r.path)).toEqual(['/m/b']);
    });
    And('기타는 전체에서 남은 공간과 모델과 보관함을 뺀 값이다', () => {
      expect(out.map((d) => d.other)).toEqual([350 * G, 330 * G]);
    });
  });
});
