import App from '../App.vue';
import { scenario } from './scenario';

// 검수용(App): 모델 라이브러리(#models)의 상태별 화면(HOST-003). 종류를 누르면 파일 쪽, 끝에서 '더 보기'.
export default {
  title: 'App/방장/모델/라이브러리',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'HOST-003' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Kinds = { name: '종류', loaders: [scenario('models-many', 'models')] };
export const Empty = { name: '비어 있음', loaders: [scenario('models-empty', 'models')] };
export const Failed = { name: '실패', loaders: [scenario('models-failed', 'models')] };
