import type { AssetDto } from '@bitten/contracts';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { type GalleryPhoto, type GalleryPort, provideGallery } from '../lib/gallery-port';
import { ownerGallery } from '../lib/owner-gallery';
import type { ShelfPhase } from '../lib/photo-source';
import { useBitten } from '../lib/store';
import GalleryView from '../views/GalleryView.vue';
import { scenario, withScreen } from './scenario';

// 검수용(CDD): 갤러리는 역할과 무관하게 한 화면(GAL-001 5). 방장 = 실제 포트, 참여자 = 같은 화면에 참여자 포트(풀린 봉인본·잠김·불러오는 중).
export default {
  title: 'App/공통/갤러리/격자',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'GAL-001' },
  decorators: [withScreen],
};

const HOUR = 3_600_000;
const asset = (i: number, prompt: string, ago: number): AssetDto => ({
  id: `a${i}`,
  jobId: `j${i}`,
  prompt,
  model: 'sdxl',
  width: 512,
  height: 512,
  seed: i,
  favorite: i === 2,
  createdAt: Date.now() - ago,
  location: 'library',
});
const LIBRARY = [
  asset(1, '비 오는 골목, 네온', 0),
  asset(2, '비 오는 골목, 네온', 60_000),
  asset(3, '고양이 수채화', 2 * HOUR),
  asset(4, '겨울 숲 오두막', 30 * HOUR),
];
/** GAL-001 원본 비율 배치 극한 값: 세로·가로·정사각·파노라마(3:1 넘음)·세로 띠가 섞인 하루 + 한 장뿐인 날. */
const SIZES: readonly (readonly [number, number])[] = [
  [832, 1216],
  [1216, 832],
  [1024, 1024],
  [768, 1344],
  [1344, 768],
  [2048, 512],
  [896, 1152],
  [1152, 896],
  [512, 1536],
  [1024, 1024],
  [1536, 640],
  [832, 1216],
  [1216, 832],
  [960, 1280],
  [1280, 720],
  [1024, 1024],
];
const MIXED = [
  ...SIZES.map(([w, h], i) => ({ ...asset(10 + i, `원본 비율 ${w}×${h}`, i * 61_000), width: w, height: h })),
  { ...asset(40, '하루 한 장', 30 * HOUR), width: 832, height: 1216 },
];
const withLibrary = async () => {
  useBitten().state.assets = [...LIBRARY, ...MIXED];
};

const ownerView = {
  components: { GalleryView },
  setup: () => provideGallery(ownerGallery()),
  template: '<GalleryView />',
};
export const Owner = {
  name: '방장 · 전체',
  render: () => ownerView,
  loaders: [scenario('idle', 'gallery'), withLibrary],
};

/** 참여자 포트(스토리용): 그림 주소만 fake host에서 빌리고, 동작은 역할 표 그대로. */
const memberPort = (
  phase: ShelfPhase,
  photos: readonly GalleryPhoto[],
  binned: readonly GalleryPhoto[] = [],
): GalleryPort => ({
  role: 'member',
  photos: computed(() => photos),
  phase: computed(() => phase),
  sharing: computed(() => true),
  note: computed(() => '지수님의 PC를 거쳐 생성'),
  thumb: (id) => api.fileUrl(id, 'thumb'),
  src: (id) => api.fileUrl(id),
  reload: async () => undefined,
  favorite: async () => true,
  move: async () => true,
  publishing: ref<string>(),
  publishable: async () => ({ bytes: new Uint8Array() }),
  bin: {
    items: computed(() => binned),
    load: async () => undefined,
    empty: async () => undefined,
    dependents: async () => 0,
  },
});
const memberView = (phase: ShelfPhase, photos: readonly GalleryPhoto[] = [], binned: readonly GalleryPhoto[] = []) => ({
  components: { GalleryView },
  setup: () => provideGallery(memberPort(phase, photos, binned)),
  template: '<GalleryView />',
});
const MINE: GalleryPhoto[] = LIBRARY.map(({ id, prompt, model, width, height, createdAt }) => ({
  id,
  prompt,
  model,
  width,
  height,
  createdAt,
  favorite: false,
}));
export const Member = {
  name: '참여자 · 전체(같은 격자)',
  render: () => memberView('ready', MINE),
  loaders: [scenario('idle', 'gallery')],
};
export const MemberLocked = { name: '참여자 · 잠김(복구 비밀번호)', render: () => memberView('locked') };
export const MemberLoading = { name: '참여자 · 푸는 중', render: () => memberView('loading') };
/** 참여자 휴지통: 방장과 같은 화면, 칸마다 남은 날(29일·3일·옮긴 때 모름 = 30일). */
export const MemberTrash = {
  name: '참여자 · 휴지통(남은 날)',
  render: () =>
    memberView(
      'ready',
      MINE.slice(3),
      MINE.slice(0, 3).map((p, i) => ({
        ...p,
        ...(i < 2 ? { trashedAt: Date.now() - (i === 0 ? 1 : 27) * 86_400_000 } : {}),
      })),
    ),
  loaders: [scenario('idle', 'gallery')],
  play: ({ canvasElement }: { canvasElement: HTMLElement }) => {
    [...canvasElement.querySelectorAll<HTMLButtonElement>('[role=radio]')]
      .find((b) => b.textContent?.includes('휴지통'))
      ?.click();
  },
};
