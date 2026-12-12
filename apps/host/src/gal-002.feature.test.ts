import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createAssetService } from './assets.ts';
import { createMemoryBlobStore } from './blob-store.ts';
import { createMemoryStore } from './store.ts';

// GAL-002 동작 사례의 정본은 features/GAL-002.feature. 시나리오·단계가 어긋나면 이 파일이 실패한다.
const feature = await loadFeature('apps/host/features/GAL-002.feature');

const asset = (id: string) => ({
  id,
  jobId: `job-${id}`,
  createdAt: 1000,
  location: 'library' as const,
  favorite: false,
  name: `${id}.png`,
  tags: [],
  prompt: 'a cat',
  model: 'sdxl.safetensors',
  width: 512,
  height: 512,
  seed: 1,
});

/** 라이브러리·비밀 폴더 저장소가 따로인 자산 서비스. `files`에 있는 id만 실제 파일이 있다. */
async function setup(ids: readonly string[], files: readonly string[]) {
  const store = createMemoryStore();
  const library = createMemoryBlobStore();
  const vault = createMemoryBlobStore();
  for (const id of ids) await store.assets.put(asset(id));
  for (const id of files) await library.put(id, new Uint8Array([1, 2, 3]));
  const assets = createAssetService({ store, now: () => 3000, stores: { library, vault } });
  return { store, library, vault, assets };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('옮기다 멈추면 다시 켤 때 이어서 끝낸다', ({ Given, When, Then }) => {
    let s: Awaited<ReturnType<typeof setup>>;
    Given('라이브러리에 있는 사진 한 장', async () => {
      s = await setup(['a'], ['a']);
    });
    When('비밀 폴더로 옮기다 확정 직전에 멈추면', async () => {
      const crash = () => {
        throw new Error('crash');
      };
      await expect(s.assets.relocate(['a'], 'vault', { onBeforeCommit: crash })).rejects.toThrow('crash');
    });
    Then('사진은 아직 라이브러리에 있고 옮기는 중으로 기록된다', () => {
      expect(s.store.assets.get('a')?.location).toBe('library');
      expect(s.store.assets.listPending()).toHaveLength(1);
    });
    When('다시 켜서 복구하면', async () => {
      await s.assets.recoverPending();
    });
    Then('사진은 비밀 폴더에만 있고 옮기는 중 기록은 없다', async () => {
      expect(s.store.assets.get('a')?.location).toBe('vault');
      expect(s.store.assets.listPending()).toHaveLength(0);
      expect(await s.library.exists('a')).toBe(false);
      expect(await s.vault.exists('a')).toBe(true);
    });
  });

  Scenario('대상에 쓰다 실패하면 아무것도 바뀌지 않는다', ({ Given, When, Then, And }) => {
    let s: Awaited<ReturnType<typeof setup>>;
    Given('라이브러리에 있는 사진 두 장 중 하나는 파일이 없다', async () => {
      s = await setup(['a', 'b'], ['a']);
    });
    When('둘을 비밀 폴더로 옮기면', async () => {
      await expect(s.assets.relocate(['a', 'b'], 'vault')).rejects.toThrow();
    });
    Then('옮기기는 실패하고 두 장 모두 라이브러리에 그대로 있다', () => {
      expect(s.store.assets.get('a')?.location).toBe('library');
      expect(s.store.assets.get('b')?.location).toBe('library');
      expect(s.store.assets.listPending()).toHaveLength(0);
    });
    And('비밀 폴더에는 파일이 하나도 남지 않는다', async () => {
      expect(await s.vault.exists('a')).toBe(false);
      expect(await s.library.exists('a')).toBe(true);
    });
  });
});
