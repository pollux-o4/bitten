import type { LinkDto } from '@bitten/contracts';
import { BBentoGrid } from '@bitten/ui';
import MemberWorkerSettings from '../views/MemberWorkerSettings.vue';
import LinkSettings from '../views/settings/LinkSettings.vue';

export default {
  title: 'App/방장/설정/방 공유/방 연결',
  component: LinkSettings,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-018' },
};

const base: Omit<LinkDto, 'id' | 'name' | 'status'> = {
  fingerprint: 'a'.repeat(43),
  safetyNumber: '123456789012345678901234567890',
  createdAt: 1_700_000_000_000,
  quota: { maxRuns: 20, per: 'day', maxQueued: 2 },
  runs: 3,
  gpuMin: 4,
  published: [],
  membersMayUse: false,
  reachable: true,
};

const render = (initialLinks: LinkDto[]) => () => ({
  components: { BBentoGrid, LinkSettings },
  setup: () => ({ initialLinks }),
  template: '<BBentoGrid style="max-width:720px"><LinkSettings :initial-links="initialLinks" /></BBentoGrid>',
});

export const Empty = { name: '빈 목록', render: render([]) };
export const Pending = {
  name: '대기 요청',
  render: render([{ ...base, id: 'l-1', name: '나래 방', status: 'pending-in' }]),
};
export const Active = {
  name: '연결됨',
  render: render([{ ...base, id: 'l-2', name: '나래 방', status: 'active' }]),
};
export const Broken = {
  name: '열쇠 바뀜',
  render: render([{ ...base, id: 'l-3', name: '나래 방', status: 'broken' }]),
};
export const MemberWorker = {
  name: '참여자 일꾼 보태기',
  render: () => ({
    components: { BBentoGrid, MemberWorkerSettings },
    template: '<BBentoGrid style="max-width:720px"><MemberWorkerSettings /></BBentoGrid>',
  }),
};
