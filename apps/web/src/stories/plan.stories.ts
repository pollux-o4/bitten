import App from '../App.vue';
import GraceNotice from '../views/GraceNotice.vue';
import { scenario } from './scenario';

const PLAN = 'plan';

// 검수용(App): 설정 › 이용 등급(LIC-001 화면). 유예 배너는 설정 밖 화면 맨 위 한 줄(GraceNotice).
export default {
  title: 'App/방장/설정/이용 등급',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'LIC-001' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Free = { name: '무료(잠김)', loaders: [scenario('plan-free', 'settings', PLAN)] };
export const Trial = { name: '체험', loaders: [scenario('generating', 'settings', PLAN)] };
export const Pro = { name: 'Pro', loaders: [scenario('plan-pro', 'settings', PLAN)] };
export const Grace = { name: '유예 중', loaders: [scenario('plan-grace', 'settings', PLAN)] };
/** 앱 위 배너 단독(설정 밖 모든 화면 맨 위). 작업은 막지 않는 한 줄. */
export const GraceBanner = {
  name: '유예 중 · 앱 위 배너',
  parameters: { layout: 'padded' },
  loaders: [scenario('plan-grace', 'home')],
  render: () => ({ components: { GraceNotice }, template: '<GraceNotice />' }),
};
