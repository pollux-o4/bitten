import App from '../App.vue';
import { guide } from '../lib/install';
import InstallGuide from '../views/InstallGuide.vue';
import { scenario } from './scenario';

// 검수용(App): 접속 직후·설정에서 여는 설치 안내(UI-002).
export default {
  title: 'App/설정/설치 안내',
  component: InstallGuide,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
};

const phone = { status: 'ready', device: 'phone', shareable: true, auto: true };
const desktop = { ...phone, status: 'manual', device: 'desktop' };
export const Phone = { name: '휴대폰 · 접속 직후', args: phone };
export const Ios = { name: 'iPhone·iPad', args: { ...phone, status: 'ios', auto: false } };
export const Desktop = { name: 'PC · 주소 복사', args: desktop };
export const DesktopLocal = { name: 'PC · 로컬 주소', args: { ...desktop, shareable: false } };
/** 홈 위에 뜬 모습: 무엇을 가리는지 본다. */
export const OnHome = {
  name: '홈 위',
  loaders: [scenario('idle', 'home')],
  beforeEach: () => {
    guide.open();
    return guide.close;
  },
  render: () => ({ components: { App }, template: '<App />' }),
};
