import type { AssetDto } from '@bitten/contracts';
import { useBitten } from '../lib/store';
import MemberGallery from '../views/MemberGallery.vue';
import OwnerSharedGallery from '../views/OwnerSharedGallery.vue';
import { scenario } from './scenario';

// 검수용(App): 갤러리 「피드」(SHARE-006). 참여자: 보기·내리기·빈·닫힘(방장 Pro 끝남, UI-012). 방장: 보기·올리기(5).
export default {
  title: 'App/방장/갤러리/공유본',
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

const asset = (i: number, prompt: string): AssetDto => ({
  id: `a${i}`,
  jobId: `j${i}`,
  prompt,
  model: 'sdxl',
  width: 512,
  height: 512,
  seed: i,
  favorite: false,
  createdAt: Date.now() - i * 3_600_000,
  location: 'library',
});
const withLibrary = async () => {
  useBitten().state.assets = [asset(1, '비 오는 골목, 네온'), asset(2, '고양이 수채화'), asset(3, '겨울 숲 오두막')];
};
const owner = { components: { OwnerSharedGallery }, template: '<OwnerSharedGallery />' };
export const Owner = {
  name: '방장 · 공용 3장',
  render: () => owner,
  loaders: [scenario('idle', 'gallery'), withLibrary],
};
