import App from '../App.vue';
import InstallGuide from '../views/InstallGuide.vue';
import { scenario } from './scenario';

// 검수용(App): 접속 직후 뜨는 상단 설치 알림(UI-002).
export default {
  title: 'App/설정/일반/설치/알림',
  component: InstallGuide,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
};

export const Phone = { name: '휴대폰 · 바로 설치', args: { status: 'ready', device: 'phone' } };
export const PhoneLan = { name: '휴대폰 · Tailscale 전', args: { status: 'insecure', device: 'phone' } };
export const Desktop = { name: 'PC · 휴대폰 설치 권유', args: { status: 'manual', device: 'desktop' } };
/** 홈 위에 뜬 모습: 화면 내용이 알림 아래로 내려가 가리지 않는다. */
export const OnHome = {
  name: '홈 위',
  loaders: [scenario('idle', 'home')],
  render: () => ({ components: { App }, template: '<App />' }),
};
