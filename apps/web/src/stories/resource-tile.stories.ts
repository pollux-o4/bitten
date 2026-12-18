import type { EngineDto, HostSessionDto, RunnableDto, UsageDto } from '@bitten/contracts';
import RunnableDot from '../views/RunnableDot.vue';
import ResourceTile from '../views/settings/ResourceTile.vue';

const NOW = 1_700_000_000_000;
const ENGINES: EngineDto[] = [
  { id: 'local', label: 'Colab T4', state: 'up', device: 'Tesla T4', queue: 2, vram: { used: 6.4, total: 15 } },
];
const SESSION: HostSessionDto = { kind: 'colab', endsAt: NOW + 45 * 60_000 };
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
    setup: () => ({ engines: ENGINES, session: SESSION, usage: USAGE, now: NOW }),
    template: '<ResourceTile :engines="engines" :session="session" :usage="usage" :now="now" />',
  }),
};

export const SessionEnded = {
  name: '세션 종료',
  render: () => ({
    components: { ResourceTile },
    setup: () => ({
      engines: ENGINES,
      session: { kind: 'colab', endsAt: NOW - 1000 },
      usage: { since: NOW, users: [], workflows: [] },
      now: NOW,
    }),
    template: '<ResourceTile :engines="engines" :session="session" :usage="usage" :now="now" />',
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
