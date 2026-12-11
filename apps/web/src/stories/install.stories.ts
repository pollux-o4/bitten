import { BBentoGrid } from '@bitten/ui';
import InstallPanel from '../views/InstallPanel.vue';

// 검수용(App): 앱 설치 칸(UI-002) — PC 칸·휴대폰 칸. 브라우저 신호 대신 상태를 직접 넘긴다.
export default {
  title: 'App/설정/앱 설치/설치 전',
  component: InstallPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'UI-002' },
  decorators: [
    () => ({ components: { BBentoGrid }, template: '<BBentoGrid style="max-width:720px"><story /></BBentoGrid>' }),
  ],
};
const base = { folded: true, progress: { done: 0, total: 3 } };
const pc = { ...base, device: 'desktop', progress: { done: 2, total: 4 } };

export const Ready = { name: '휴대폰 · 설치 가능', args: { ...base, status: 'ready', device: 'phone' } };
export const Insecure = { name: '휴대폰 · Tailscale 전', args: { ...base, status: 'insecure', device: 'phone' } };
export const Ios = { name: 'iPhone·iPad', args: { ...base, status: 'ios', device: 'phone' } };
export const ReadyDesktop = { name: 'PC · 설치 가능', args: { ...pc, status: 'ready' } };
export const ManualDesktop = { name: 'PC · 브라우저 메뉴', args: { ...pc, status: 'manual' } };
