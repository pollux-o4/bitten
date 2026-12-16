import FeedView from '../views/FeedView.vue';
import { scenario, withGallery } from './scenario';

// 검수용(App): 피드(SHARE-013). 채널 칩·게시물 카드·글쓰기·채널 관리. 부품은 Components/Structure/Photos/Circle/Feed.
const openChannels = async ({ canvasElement }: { canvasElement: HTMLElement }) => {
  await new Promise((r) => setTimeout(r, 400));
  canvasElement.querySelector<HTMLButtonElement>('.manage')?.click();
};
export default {
  title: 'App/공통/피드',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-013' },
  args: { side: 'member' },
  decorators: [withGallery],
};
export const Circle = {
  name: '서클 피드 · 채널·게시물',
  loaders: [scenario('shared-circle', 'gallery')],
};
export const Owner = {
  // 극한 시드: 채널 많음·이름 상한 무공백·본문 상한(FEED_EXTREME). 머리 한 줄·채널 시트가 버티는지 본다.
  name: '방장 · 채널 관리(극한)',
  args: { side: 'owner' },
  loaders: [scenario('shared-extreme', 'gallery')],
  play: openChannels,
};
export const Empty = { name: '빈 · 아직 올라온 게시물 없음', loaders: [scenario('shared-empty', 'gallery')] };
export const Closed = { name: '닫힘 · 방장 Pro 끝남', loaders: [scenario('shared-closed', 'gallery')] };
export const Activity = {
  name: '활동 · 내 게시물에 좋아요·댓글',
  loaders: [scenario('shared-circle', 'gallery', 'activity')],
};
