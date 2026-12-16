import App from '../App.vue';
import { scenario } from './scenario';

// 검수용(App): 홈 만들기 폼 — 커스텀 여럿(입력 많은 것·없는 것·긴 이름), 원시 키 이름표, 엔진 2대.
export default {
  title: 'App/방장/홈/만들기 폼',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'CUS-001' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Form = { name: '커스텀 여럿 · 엔진 2대', loaders: [scenario('home-form', 'home')] };
