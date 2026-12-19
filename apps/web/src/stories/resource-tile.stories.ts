import type { EngineDto, RunnableDto, StorageDto, UsageDto } from '@bitten/contracts';
import RunnableDot from '../views/RunnableDot.vue';
import ResourceTile from '../views/settings/ResourceTile.vue';

const NOW = 1_700_000_000_000;
const GIB = 2 ** 30;
const ENGINES: EngineDto[] = [
  {
    id: 'local',
    label: 'Colab T4',
    state: 'up',
    device: 'Tesla T4',
    gpuUtil: 37,
    queue: 2,
    vram: { used: 6.4, total: 15 },
  },
];
const STORAGE: StorageDto = {
  disks: [{ id: 'd1', name: 'Models', engine: 'local', label: 'Colab T4', total: 100 * GIB, free: 42 * GIB }],
  roots: [{ path: '/models', disk: 'd1', bytes: 28 * GIB, files: 12 }],
  files: 12,
  bytes: 28 * GIB,
  unknown: 0,
  unreadable: [],
  truncated: false,
};
const USAGE: UsageDto = {
  since: NOW - 3_600_000,
  users: [
    { id: 'owner', name: 'owner', kind: 'owner', runs: 5, gpuSec: 120, running: 0 },
    { id: 'm1', name: '민수', kind: 'member', runs: 2, gpuSec: 48, running: 1 },
  ],
  workflows: [
    { id: 'local:portrait.json', runs: 5, gpuSec: 120, running: 0 },
    { id: 'local:upscale.json', runs: 2, gpuSec: 48, running: 1 },
  ],
  active: [
    { jobId: 'j-run', owner: 'm1', name: '민수', workflow: 'local:upscale.json', status: 'running', progress: 0.6 },
    { jobId: 'j-wait', owner: 'owner', name: 'owner', workflow: 'local:portrait.json', status: 'queued', progress: 0 },
  ],
};

export default {
  title: 'App/방장/설정/일반/자원',
  tags: ['review'],
  parameters: { spec: 'HOST-007' },
};

export const Normal = {
  name: '자원 현황',
  render: () => ({
    components: { ResourceTile },
    setup: () => ({ engines: ENGINES, usage: USAGE, storage: STORAGE, now: NOW }),
    template: '<ResourceTile :engines="engines" :usage="usage" :storage="storage" :now="now" />',
  }),
};

/** HOST-007: 내 GPU와 RemoteWorker 일꾼(Colab)이 같이 보이는 방 하나(ADR-0041). */
export const WithWorker = {
  name: '일꾼 연결',
  render: () => ({
    components: { ResourceTile },
    setup: () => ({
      engines: [
        {
          id: 'local',
          label: '내 PC',
          state: 'up',
          device: 'RTX 4090',
          gpuUtil: 12,
          queue: 0,
          vram: { used: 8, total: 24 },
        },
        {
          id: 'colab',
          label: 'Colab T4',
          role: 'worker',
          endsAt: NOW + 3 * 3_600_000 + 20 * 60_000,
          state: 'up',
          device: 'Tesla T4',
          queue: 0,
          vram: { used: 4.2, total: 15 },
        },
      ] satisfies EngineDto[],
      usage: USAGE,
      storage: STORAGE,
      now: NOW,
    }),
    template: '<ResourceTile :engines="engines" :usage="usage" :storage="storage" :now="now" />',
  }),
};

const ENDING_WORKER: EngineDto = {
  id: 'colab',
  label: 'Colab T4',
  role: 'worker',
  endsAt: NOW + 8 * 60_000,
  state: 'up',
  device: 'Tesla T4',
  queue: 1,
  vram: { used: 12.8, total: 15 },
};
/** HOST-006: 일꾼 세션이 곧 끝나거나 끝난 사실 줄(경고·위험 색). */
export const WorkerEnding = {
  name: '일꾼 곧 꺼짐 · 꺼짐',
  render: () => ({
    components: { ResourceTile },
    setup: () => ({
      engines: [
        ENDING_WORKER,
        { id: 'colab2', label: 'Colab L4', role: 'worker', endsAt: NOW - 1000, state: 'down', queue: 0 },
      ],
      usage: { since: NOW, users: [], workflows: [], active: [] },
      now: NOW,
    }),
    template: '<ResourceTile :engines="engines" :usage="usage" :now="now" />',
  }),
};

export const WithLinkedRoom = {
  name: '연결된 방 자원',
  render: () => ({
    components: { ResourceTile },
    setup: () => ({
      engines: ENGINES,
      linkedResources: [
        {
          linkId: 'l-narae',
          linkName: '나래 방',
          gpu: 'Tesla T4',
          vram: { used: 4, total: 15 },
          state: 'up',
          queue: 1,
        },
      ],
      usage: {
        ...USAGE,
        users: [...USAGE.users, { id: 'l-narae', name: '나래 방', kind: 'room', runs: 3, gpuSec: 90, running: 0 }],
      } satisfies UsageDto,
      storage: STORAGE,
      now: NOW,
    }),
    template:
      '<ResourceTile :engines="engines" :linked-resources="linkedResources" :usage="usage" :storage="storage" :now="now" />',
  }),
};

export const Signals = {
  name: '실행 신호등',
  render: () => ({
    components: { RunnableDot },
    setup: () => ({
      list: [
        { engine: 'local', verdict: 'go' },
        { engine: 'local', verdict: 'wait', reason: 'queue', waitSec: 180 },
        { engine: 'local', verdict: 'no', reason: 'vram', needGb: 13.2, freeGb: 12 },
        { engine: 'local', verdict: 'no', reason: 'down' },
        { engine: 'local', verdict: 'no', reason: 'session' },
      ] satisfies RunnableDto[],
    }),
    template: '<div style="display:grid;gap:8px"><RunnableDot v-for="(r, i) in list" :key="i" :runnable="r" /></div>',
  }),
};
