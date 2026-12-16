import FeedView from '../views/FeedView.vue';
import { scenario, withGallery } from './scenario';

// 검수용(App): 피드(SHARE-006). 갤러리 격자와 따로 서클 그림을 한 장씩 크게 본다. 부품은 Components/Structure/Photos/Circle/Feed.
// 하트·저장은 계약이 없어 화면 상태만. 휴대폰 폭으로 보면 실제 느낌에 가깝다.
const dblTapFirst = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await new Promise((r) => setTimeout(r, 600));
  canvasElement.querySelector('.pic')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
};
export default {
  title: 'App/공통/피드',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-006' },
  args: { side: 'member' },
  decorators: [withGallery],
};
export const Circle = {
  name: '서클 다섯 명 · 더블탭 하트',
  loaders: [scenario('shared-circle', 'gallery')],
  play: dblTapFirst,
};
export const Owner = { name: '방장 · 서클 3장', args: { side: 'owner' }, loaders: [scenario('idle', 'gallery')] };
export const Empty = { name: '빈 · 아직 올라온 그림 없음', loaders: [scenario('shared-empty', 'gallery')] };
export const Closed = { name: '닫힘 · 방장 Pro 끝남', loaders: [scenario('shared-closed', 'gallery')] };
export const Activity = {
  name: '활동 · 내 그림에 좋아요 2·댓글 1',
  loaders: [scenario('shared-circle', 'gallery', 'activity')],
};
