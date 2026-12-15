import FeedView from '../views/FeedView.vue';
import { scenario } from './scenario';

// 검수용(App): 서클 프로필(SHARE-009). 피드 서클 줄에서 사람을 눌러 들어간다. 부품은 Components/Structure/Photos/Circle/Feed.
// 프로필은 주소 항목(#gallery/@<author>)이다. 가짜 host의 열쇠는 a-<이름>, 방장은 host.
const MINE = '@a-민지';
const JISU = '@a-지수';
const HOST = '@host';
export default {
  title: 'App/공통/프로필',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-009' },
  args: { side: 'member' },
};
export const Mine = {
  name: '내 프로필 · 아바타·소개·편집',
  loaders: [scenario('shared-circle', 'gallery', MINE)],
};
export const Other = {
  name: '지수 프로필 · 게시물 격자',
  loaders: [scenario('shared-circle', 'gallery', JISU)],
};
export const Plain = {
  name: '방장 · 소개·아바타 없음',
  loaders: [scenario('shared-circle', 'gallery', HOST)],
};
