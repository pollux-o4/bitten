import FeedView from '../views/FeedView.vue';
import { scenario } from './scenario';

// 검수용(App): 피드(SHARE-006). 갤러리 격자와 따로 서클 그림을 한 장씩 크게 본다. 더블탭 좋아요·저장은 화면 상태만.
export default {
  title: 'App/공통/피드',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-006' },
  args: { side: 'member' },
};
export const Member = { name: '참여자 · 서클 3장', loaders: [scenario('idle', 'gallery')] };
export const Owner = { name: '방장 · 서클 3장', args: { side: 'owner' }, loaders: [scenario('idle', 'gallery')] };
export const Empty = { name: '빈 · 아직 올라온 그림 없음', loaders: [scenario('shared-empty', 'gallery')] };
export const Closed = { name: '닫힘 · 방장 Pro 끝남', loaders: [scenario('shared-closed', 'gallery')] };
