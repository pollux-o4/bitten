// 사진 목록·보기 한 부품(PhotoShelf)의 데이터 소스(Strategy). 비밀 폴더·참여자 내 그림·공용 갤러리가 소스만 바꿔 같은 화면을 쓴다.
// 상태 갈래(불러오는 중·빈·실패·잠김·닫힘)는 usePhotoList 한 곳에서 정한다(UI-012).
import type { JobDto, SharedItemDto } from '@bitten/contracts';
import { getCurrentInstance, onBeforeUnmount, type Ref, ref, watch } from 'vue';
import { altText } from './format';
import { ApiError } from './http';
import { deviceKey } from './member-keys';
import { openSealed } from './member-seal';
import { memberApi, type SharedGalleryApi } from './share-api';

export interface Photo {
  id: string;
  createdAt: number;
  alt: string;
  /** 공용: 올린 사람(방장이면 비움). */
  by?: string | undefined;
  /** 공용: 이 사람이 내릴 수 있음. */
  removable?: boolean;
  /** 참여자 내 그림: 그 결과를 만든 값(「설정값도 함께」). */
  settings?: Record<string, unknown>;
}

/** 이 기기에 봉인 열쇠가 없음(SHARE-005 9): 화면은 복구 비밀번호를 묻는다. */
class NeedsKey extends Error {}

export interface PhotoSource {
  /** 같은 소스인지(바뀌면 다시 불러온다). */
  readonly key: string;
  list(): Promise<Photo[]>;
  /** 그릴 주소. blob: 주소면 목록이 내릴 때 돌려준다. */
  src(p: Photo): Promise<string> | string;
}

/** 이미 손에 든 목록(비밀 폴더: store가 정본). 목록이 바뀌면 key가 바뀐다. */
export const heldSource = (name: string, items: readonly Photo[], src: (id: string) => string): PhotoSource => ({
  key: `${name}:${items.map((p) => p.id).join()}`,
  list: async () => [...items],
  src: (p) => src(p.id),
});

/** SHARE-006: 공용 갤러리. 방장·참여자는 api만 다르다. */
export const sharedSource = (api: SharedGalleryApi): PhotoSource => ({
  key: 'shared',
  list: async () => (await api.list({ order: 'new' })).map(sharedPhoto),
  src: (p) => api.fileUrl(p.id),
});
const sharedPhoto = (s: SharedItemDto): Photo => ({
  id: s.id,
  createdAt: s.createdAt,
  alt: s.name ?? '',
  by: s.name,
  removable: s.removable,
});

/** SHARE-008: 참여자 내 그림. 봉인본을 받아 이 기기 열쇠로 풀어 그린다(host에는 평문이 없다). */
export async function openMine(id: string): Promise<Uint8Array> {
  const key = await deviceKey.get();
  if (!key) throw new NeedsKey();
  return openSealed(key, await memberApi.sealed(id));
}
export const mineSource = (jobs: readonly JobDto[]): PhotoSource => ({
  key: `mine:${jobs.map((j) => `${j.id}${j.assetIds.length}`).join()}`,
  list: async () =>
    jobs.flatMap((j) =>
      j.assetIds.map((id) => ({ id, createdAt: j.createdAt, alt: altText(j.prompt), settings: { prompt: j.prompt } })),
    ),
  src: async (p) => URL.createObjectURL(new Blob([new Uint8Array(await openMine(p.id))])),
});

export type ShelfPhase = 'loading' | 'ready' | 'failed' | 'locked' | 'closed';

/** 소스 → 화면 상태. 주소는 한 장씩 풀되 실패한 장만 비운다(나머지는 보인다). */
export function usePhotoList(source: Ref<PhotoSource>) {
  const phase = ref<ShelfPhase>('loading');
  const items = ref<Photo[]>([]);
  const srcs = ref<Record<string, string | null>>({});
  let made: string[] = [];
  const release = () => {
    for (const u of made) URL.revokeObjectURL(u);
    made = [];
  };
  async function load(s: PhotoSource): Promise<void> {
    phase.value = 'loading';
    try {
      items.value = await s.list();
    } catch (err) {
      phase.value = err instanceof ApiError && err.code === 'plan.proRequired' ? 'closed' : 'failed';
      return;
    }
    release();
    srcs.value = {};
    const results = await Promise.allSettled(items.value.map(async (p) => s.src(p)));
    if (results.some((r) => r.status === 'rejected' && r.reason instanceof NeedsKey)) {
      phase.value = 'locked';
      return;
    }
    results.forEach((r, i) => {
      const id = items.value[i]?.id ?? '';
      srcs.value[id] = r.status === 'fulfilled' ? r.value : null;
      if (r.status === 'fulfilled' && r.value.startsWith('blob:')) made.push(r.value);
    });
    phase.value = 'ready';
  }
  watch(
    () => source.value.key,
    () => void load(source.value),
    { immediate: true },
  );
  if (getCurrentInstance()) onBeforeUnmount(release);
  return { phase, items, srcs, reload: () => load(source.value) };
}
