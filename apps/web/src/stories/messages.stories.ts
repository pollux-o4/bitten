import FeedView from '../views/FeedView.vue';
import { scenario } from './scenario';

// 검수용(App): 서클 1:1 메시지(SHARE-011). 피드 오른쪽 위 보내기 아이콘 → 목록 → 대화. 부품은 Components/Structure/Photos/Circle/Messages.
// 대화 상대는 주소 항목(#gallery/dm/<author>). 가짜 host 열쇠는 a-<이름>, 방장은 host.
const INBOX = 'dm';
const JISU = 'dm/a-지수';
export default {
  title: 'App/공통/메시지',
  component: FeedView,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'SHARE-011' },
  args: { side: 'member' },
};
export const Inbox = { name: '대화 목록 · 안 읽음 1', loaders: [scenario('shared-circle', 'gallery', INBOX)] };
export const Chat = { name: '지수와 대화', loaders: [scenario('shared-circle', 'gallery', JISU)] };
export const Empty = { name: '빈 · 아직 대화 없음', loaders: [scenario('shared-empty', 'gallery', INBOX)] };
