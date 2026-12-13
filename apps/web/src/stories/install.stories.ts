import { BBentoGrid } from '@bitten/ui';
import InstallPanel from '../views/InstallPanel.vue';

// 검수용(App): 앱 설치 칸(UI-002) — 서버 PC 칸·다른 기기 칸. 브라우저 신호 대신 상태를 직접 넘긴다.
export default {
  title: 'App/설정/일반/설치/설치 전',
  component: InstallPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'UI-002' },
  decorators: [
    () => ({ components: { BBentoGrid }, template: '<BBentoGrid style="max-width:720px"><story /></BBentoGrid>' }),
  ],
};
const phone = { role: 'remote', device: 'phone' } as const;
const base = { folded: true, progress: { done: 0, total: 3 } };
const server = { ...base, here: { role: 'server', device: 'desktop' }, progress: { done: 2, total: 4 } };

export const Ready = { name: '휴대폰 · 설치 가능', args: { ...base, status: 'ready', here: phone } };
export const Insecure = { name: '휴대폰 · Tailscale 전', args: { ...base, status: 'insecure', here: phone } };
export const Laptop = {
  name: '노트북 · 설치 가능',
  args: { ...base, status: 'ready', here: { role: 'remote', device: 'desktop' } },
};
export const ReadyServer = { name: '서버 PC · 설치 가능', args: { ...server, status: 'ready' } };
export const ManualServer = { name: '서버 PC · 브라우저 메뉴', args: { ...server, status: 'manual' } };
