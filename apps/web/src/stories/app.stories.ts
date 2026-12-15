import App from '../App.vue';
import { scenario } from './scenario';

// 검수용(App): 실제 웹 화면(App.vue)을 가짜 host 위에서 띄운다. 웹과 Storybook이 같은 코드를 본다.
export default {
  title: 'App/방장/홈/생성',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'GEN-001' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Generating = { name: '홈 · 생성 중', loaders: [scenario('generating', 'home')] };
export const Idle = { name: '홈 · 대기', loaders: [scenario('idle', 'home')] };
export const OwnerWaiting = { name: '홈 · 대기 중(참여자 생성 중)', loaders: [scenario('owner-waiting', 'home')] };
export const Gallery = { name: '갤러리', loaders: [scenario('idle', 'gallery')] };
export const Offline = { name: '연결 끊김', loaders: [scenario('offline', 'home')] };
