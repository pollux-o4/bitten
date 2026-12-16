import App from '../App.vue';
import { scenario } from './scenario';

// 극한 값(extremes.ts) 검수: 방장 홈 생성 중 — 무공백 긴 워크플로 이름 · 극단 세로 · 큰 단계 수 · 긴 남은 시간 + 멈춤 버튼.
export default {
  title: 'App/방장/홈/극한',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'JOB-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const GeneratingExtreme = { name: '홈 · 생성 중(극한)', loaders: [scenario('generating-extreme', 'home')] };
