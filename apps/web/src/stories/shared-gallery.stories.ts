import MemberGallery from '../views/MemberGallery.vue';
import { scenario } from './scenario';

// 검수용(App): 참여자 갤러리 「공용」(SHARE-006). 보기·내리기·빈·닫힘(방장 Pro 끝남, UI-012).
export default {
  title: 'App/갤러리/공용',
  component: MemberGallery,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'SHARE-006' },
  args: { jobs: [], host: '지수', startShelf: 'shared' },
};
export const Shared = { name: '공용 · 3장', loaders: [scenario('idle', 'gallery')] };
export const Empty = { name: '빈 · 아직 없음', loaders: [scenario('shared-empty', 'gallery')] };
export const Closed = { name: '닫힘 · 방장 Pro 끝남', loaders: [scenario('shared-closed', 'gallery')] };
export const Mine = {
  name: '내 그림 · 이 기기에서 열기',
  args: { startShelf: 'mine', jobs: [{ id: 'j1', createdAt: 0, prompt: '노을', assetIds: ['a1'] }] },
  loaders: [scenario('idle', 'gallery')],
};
