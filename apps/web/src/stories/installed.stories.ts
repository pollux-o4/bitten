import { BBentoGrid } from '@bitten/ui';
import { ref } from 'vue';
import InstallPanel from '../views/InstallPanel.vue';

// 검수용(App): 설치한 뒤의 앱 설치 칸(UI-002). 모두 끝나면 한 줄로 접히고 펼치기·접기를 오간다.
export default {
  title: 'App/설정/일반/설치/설치 후',
  component: InstallPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'UI-002' },
};
const live = (args: Record<string, unknown>) => () => ({
  components: { BBentoGrid, InstallPanel },
  setup: () => ({ args, folded: ref(Boolean(args.folded)) }),
  template:
    '<BBentoGrid style="max-width:720px"><InstallPanel v-bind="args" :folded="folded" @fold="folded = $event" /></BBentoGrid>',
});
const server = { role: 'server', device: 'desktop' } as const;
const pcDone = { status: 'installed', here: server, progress: { done: 4, total: 4 } };

export const Folded = {
  name: '모두 끝남 · 접힘',
  args: { ...pcDone, folded: true },
  render: live({ ...pcDone, folded: true }),
};
export const Unfolded = { name: '모두 끝남 · 펼침', render: live({ ...pcDone, folded: false }) };
export const PhoneLeft = {
  name: '서버 PC 설치 · 다른 기기 남음',
  render: live({ status: 'installed', here: server, progress: { done: 2, total: 4 }, folded: true }),
};
export const Update = {
  name: '새 버전 있음',
  render: live({
    status: 'update',
    here: { role: 'remote', device: 'phone' },
    progress: { done: 3, total: 3 },
    folded: true,
  }),
};
