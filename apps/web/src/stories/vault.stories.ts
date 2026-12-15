import App from '../App.vue';
import { scenario } from './scenario';

// 검수용(App): 비밀 폴더 세 상태. 실제 App.vue를 가짜 host 위에서 띄운다.
export default {
  title: 'App/방장/갤러리/비밀 폴더',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'GAL-003' },
  render: () => ({ components: { App }, template: '<App />' }),
};

export const Setup = { name: '설정 1단계 · PIN', loaders: [scenario('vault-new', 'vault')] };
export const Locked = { name: '잠김 · PIN 입력', loaders: [scenario('vault-locked', 'vault')] };
export const Open = { name: '열림 · 사진', loaders: [scenario('vault-open', 'vault')] };
