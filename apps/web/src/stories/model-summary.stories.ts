import App from '../App.vue';
import { scenario } from './scenario';

const ENGINE = 'engine';

// 검수용(App): 설정의 모델 요약 타일(HOST-003). 목록은 라이브러리가 맡고 여기는 개수·크기·위치만.
export default {
  title: 'App/방장/모델/설정 요약',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'HOST-003' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Many = { name: '많음', loaders: [scenario('models-many', 'settings', ENGINE)] };
export const Empty = { name: '비어 있음', loaders: [scenario('models-empty', 'settings', ENGINE)] };
export const Failed = { name: '실패', loaders: [scenario('models-failed', 'settings', ENGINE)] };
