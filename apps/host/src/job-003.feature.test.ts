import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';
import { createFileStore, type JobRecord } from './store.ts';

const feature = await loadFeature('apps/host/features/JOB-003.feature');
const tmp = () => mkdtempSync(join(tmpdir(), 'bitten-job-003-'));
const makeJob = (overrides: Partial<JobRecord> & Pick<JobRecord, 'id' | 'status' | 'createdAt'>): JobRecord => ({
  prompt: 'a cat',
  model: 'sdxl',
  promptId: 'prompt-1',
  seed: 42,
  aspect: '1:1',
  width: 512,
  height: 512,
  steps: 20,
  engine: 'local',
  progress: 0,
  assetIds: [],
  ...overrides,
});

describeFeature(feature, ({ Scenario }) => {
  Scenario('재시작 후 끝난 작업과 에셋이 그대로 보인다', ({ Given, When, Then }) => {
    const dir = tmp();
    let reopened: ReturnType<typeof createFileStore>;

    Given('SQLite 저장소에 완료된 작업과 에셋을 저장한다', async () => {
      const store = createFileStore(dir);
      store.saveJob(
        makeJob({
          id: 'job-done-1',
          status: 'done',
          createdAt: 1000,
        }),
      );
      await store.assets.put({
        id: 'asset-1',
        jobId: 'job-done-1',
        name: 'asset-1.png',
        prompt: 'a cat',
        model: 'sdxl',
        width: 512,
        height: 512,
        seed: 42,
        location: 'library',
        favorite: false,
        sha256: 'abc123',
        createdAt: 1001,
      });
    });

    When('같은 DB 파일로 저장소를 다시 연다', () => {
      reopened = createFileStore(dir);
    });

    Then('완료된 작업과 에셋을 그대로 읽을 수 있다', async () => {
      const job = reopened.getJob('job-done-1');
      const asset = await reopened.assets.get('asset-1');
      expect(job?.status).toBe('done');
      expect(asset?.name).toBe('asset-1.png');
    });
  });

  Scenario('재시작 후 끝나지 않은 작업은 저장된 prompt id를 유지한다', ({ Given, When, Then }) => {
    const dir = tmp();
    let reopened: ReturnType<typeof createFileStore>;

    Given('SQLite 저장소에 실행 중인 작업과 엔진 prompt id를 저장한다', async () => {
      const store = createFileStore(dir);
      store.saveJob(
        makeJob({
          id: 'job-run-1',
          prompt: 'a dog',
          status: 'running',
          promptId: 'comfy-prompt-99',
          createdAt: 2000,
        }),
      );
    });

    When('같은 DB 파일로 저장소를 다시 연다', () => {
      reopened = createFileStore(dir);
    });

    Then('작업의 상태와 엔진 prompt id가 그대로 복구된다', async () => {
      const job = reopened.getJob('job-run-1');
      expect(job?.status).toBe('running');
      expect(job?.promptId).toBe('comfy-prompt-99');
    });
  });

  Scenario('이전 assets.json이 있으면 첫 실행에 가져오고 migrated로 이름을 바꾼다', ({ Given, When, Then }) => {
    const dir = tmp();
    let store: ReturnType<typeof createFileStore>;

    Given('데이터 디렉터리에 이전 assets.json 파일이 있다', () => {
      writeFileSync(
        join(dir, 'assets.json'),
        JSON.stringify([
          {
            id: 'legacy-1',
            jobId: 'legacy-job',
            name: 'legacy-1.png',
            prompt: 'legacy',
            model: 'sd15',
            width: 512,
            height: 512,
            seed: 7,
            createdAt: 500,
          },
        ]),
      );
    });

    When('SQLite 저장소를 처음 연다', () => {
      store = createFileStore(dir);
    });

    Then('에셋이 저장소로 가져와지고 assets.json.migrated로 이름이 바뀐다', async () => {
      const asset = await store.assets.get('legacy-1');
      expect(asset?.name).toBe('legacy-1.png');
      expect(existsSync(join(dir, 'assets.json'))).toBe(false);
      expect(existsSync(join(dir, 'assets.json.migrated'))).toBe(true);
    });
  });
});
