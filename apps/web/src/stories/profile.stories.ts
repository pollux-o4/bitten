import FeedView from '../views/FeedView.vue';
import { scenario } from './scenario';

// 검수용(App): 서클 프로필(SHARE-009). 피드 서클 줄에서 사람을 눌러 들어간다. 부품은 Components/Structure/Photos/Feed.
const openPerson =
  (name: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    for (let i = 0; i < 30; i++) {
      const hit = [...canvasElement.querySelectorAll<HTMLElement>('.row .who')].find(
        (b) => b.textContent?.trim() === name,
      );
      if (hit) return hit.click();
      await new Promise((r) => setTimeout(r, 100));
    }
  };
export default {
  title: 'App/공통/프로필',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-009' },
  args: { side: 'member' },
};
export const Mine = {
  name: '내 프로필 · 아바타·소개·편집',
  loaders: [scenario('shared-circle', 'gallery')],
  play: openPerson('나'),
};
export const Other = {
  name: '지수 프로필 · 게시물 격자',
  loaders: [scenario('shared-circle', 'gallery')],
  play: openPerson('지수'),
};
export const Plain = {
  name: '방장 · 소개·아바타 없음',
  loaders: [scenario('shared-circle', 'gallery')],
  play: openPerson('방장'),
};
