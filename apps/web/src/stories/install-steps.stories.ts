import { stepsFor } from '../lib/install/steps';
import InstallSheet from '../views/InstallSheet.vue';

// 검수용(App): 단계별 설치 안내(UI-008). 단계는 실제 판정(stepsFor)으로 만든다.
export default {
  title: 'App/설정/설치 안내/단계',
  component: InstallSheet,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-008' },
};

const url = 'https://bitten.example.ts.net';
const pc = { device: 'desktop', status: 'manual', onTailnet: false, port: '5310' } as const;
const phone = {
  device: 'phone',
  status: 'insecure',
  onTailnet: false,
  port: '5310',
  remote: { tailscale: 'running', url },
} as const;
const none = new Set<never>();

export const PcMissing = {
  name: 'PC · Tailscale 없음',
  args: { device: 'desktop', steps: stepsFor({ ...pc, remote: { tailscale: 'missing' } }, none) },
};
export const PcServe = {
  name: 'PC · 휴대폰용 주소',
  args: { device: 'desktop', steps: stepsFor({ ...pc, remote: { tailscale: 'running' } }, none) },
};
export const PcPhone = {
  name: 'PC · 휴대폰 단계',
  args: {
    device: 'desktop',
    steps: stepsFor({ ...pc, remote: { tailscale: 'running', url } }, new Set(['phoneTailscale'] as const)),
  },
};
export const PhoneReopen = {
  name: '휴대폰 · 주소 다시 열기',
  args: { device: 'phone', steps: stepsFor(phone, new Set(['phoneTailscale'] as const)) },
};
export const PhoneInstall = {
  name: '휴대폰 · 설치',
  args: { device: 'phone', steps: stepsFor({ ...phone, status: 'ready', onTailnet: true }, none) },
};
