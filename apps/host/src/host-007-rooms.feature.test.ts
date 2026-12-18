import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { createFakeComfy } from '@bitten/comfy';
import { API, apiPath, type LinkResourceDto, type UsageDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import { afterAll, expect } from 'vitest';
import type { LinkRecord } from './link-records.ts';
import { closeLinkRigs, createActiveLink, setupPair } from './link-test-rig.ts';
import { createMemoryStore, type JobRecord } from './store.ts';
import { startTestHost } from './test-host.ts';

const feature = await loadFeature('apps/host/features/HOST-007-rooms.feature');
afterAll(closeLinkRigs);

const sealTo = { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' } as const;
const doneJob = (id: string): JobRecord => ({
  id,
  promptId: id,
  workflow: 'custom-scenery',
  engine: 'eng-a',
  prompt: 'secret prompt',
  model: '',
  aspect: '1:1',
  width: 64,
  height: 64,
  steps: 1,
  status: 'done',
  progress: 1,
  createdAt: 1,
  startedAt: 1_000,
  finishedAt: 4_000,
  assetIds: [],
  seed: 1,
  sealTo,
});

/** B(방장)가 연결된 A의 자원을 묻는다. A의 엔진 목록만 바꿔 끼운다. */
async function peerResources(enginesA: readonly ComfyPort[]) {
  const { a, b } = await setupPair({ enginesA });
  const { linkB } = await createActiveLink(a, b);
  const res = await fetch(`${b.host.base}${apiPath(API.shareLinkResources, { id: linkB.id })}`);
  expect(res.status).toBe(200);
  return { text: JSON.stringify(await res.clone().json()), list: (await res.json()) as LinkResourceDto[] };
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('연결된 방이 내 GPU로 돌린 작업은 사용량 표에 방 이름 한 줄로 모인다', ({ Given, When, Then }) => {
    let base = '';
    let usage: UsageDto;
    Given('연결 "나래 방"이 내 GPU에서 작업 2개를 마친 방장 host', async () => {
      const store = createMemoryStore();
      store.saveJob(doneJob('j1'));
      store.saveJob(doneJob('j2'));
      store.links.save({ id: 'l1', createdAt: 1, name: '나래 방', status: 'active', jobs: ['j1', 'j2'] } as LinkRecord);
      base = (await startTestHost({}, store)).base;
    });
    When('사용량을 조회하면', async () => {
      usage = (await (await fetch(`${base}${API.usage}`)).json()) as UsageDto;
    });
    Then('사람별 표에 kind room "나래 방" 줄이 실행 2로 있고 봉인 값은 없다', () => {
      expect(usage.users).toContainEqual(
        expect.objectContaining({ kind: 'room', name: '나래 방', runs: 2, gpuSec: 6, running: 0 }),
      );
      expect(JSON.stringify(usage)).not.toContain('secret prompt');
    });
  });

  Scenario('연결된 방의 GPU를 내 자원 옆에 본다', ({ Given, When, Then }) => {
    let got: Awaited<ReturnType<typeof peerResources>>;
    Given('대기 1인 GPU를 가진 연결된 방', () => undefined);
    When('방장이 그 연결의 자원을 조회하면', async () => {
      got = await peerResources([createFakeComfy('eng-a', { queue: 1 })]);
    });
    Then('GPU 이름·VRAM·대기 수만 보이고 주소·엔진 id·토큰은 없다', () => {
      expect(got.list).toEqual([{ gpu: 'fake', vram: { used: 6.2, total: 16 }, state: 'up', queue: 1 }]);
      expect(got.text).not.toMatch(/eng-a|http|token/);
    });
  });

  Scenario('일꾼은 연결된 방 자원에 나오지 않는다', ({ Given, When, Then }) => {
    let got: Awaited<ReturnType<typeof peerResources>>;
    Given('일꾼 엔진을 가진 연결된 방', () => undefined);
    When('방장이 그 연결의 자원을 조회하면', async () => {
      const worker = { ...createFakeComfy('w1'), label: 'Colab', role: 'worker' as const };
      got = await peerResources([createFakeComfy('eng-a'), worker]);
    });
    Then('일꾼은 목록에 없다', () => {
      expect(got.list).toHaveLength(1);
      expect(got.text).not.toContain('Colab');
    });
  });
});
