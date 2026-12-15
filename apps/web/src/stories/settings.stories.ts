import App from '../App.vue';
import { scenario } from './scenario';

const ENGINE = 'engine';
const PRIVACY = 'privacy';

// 검수용(App): 실제 설정 화면(UI-002)을 가짜 host 위에서 띄운다.
export default {
  title: 'App/방장/설정/일반/전체',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Normal = { name: '목록', loaders: [scenario('idle', 'settings')] };
export const Engine = { name: '상세 · 생성 엔진', loaders: [scenario('idle', 'settings', ENGINE)] };
export const DiskFull = { name: '상세 · 공간 부족', loaders: [scenario('disk-full', 'settings', ENGINE)] };
export const Privacy = { name: '상세 · 개인정보', loaders: [scenario('idle', 'settings', PRIVACY)] };
export const Offline = { name: '연결 끊김', loaders: [scenario('offline', 'settings')] };
