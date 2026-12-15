import App from '../App.vue';
import { scenario } from './scenario';

const ENGINE = 'engine';

// 검수용(App): 입문자가 처음 보는 연결 화면(HOST-004). 엔진 수 0·찾음·1대와 홈 안내.
export default {
  title: 'App/방장/홈/엔진 연결',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'HOST-004' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Home = { name: '홈 · 엔진 없음', loaders: [scenario('engines-none', 'home')] };
export const None = { name: '설정 · 엔진 없음', loaders: [scenario('engines-none', 'settings', ENGINE)] };
export const Found = { name: '설정 · 이 PC에서 찾음', loaders: [scenario('engines-found', 'settings', ENGINE)] };
export const One = { name: '설정 · 엔진 1대', loaders: [scenario('engines-one', 'settings', ENGINE)] };
