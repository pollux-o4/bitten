// 사진 목록·보기 한 부품(PhotoShelf)의 데이터 소스(Strategy). 비밀 폴더·참여자 내 그림·공용 갤러리가 소스만 바꿔 같은 화면을 쓴다.
// 상태 갈래(불러오는 중·빈·실패·잠김·닫힘)는 usePhotoList 한 곳에서 정한다(UI-012).
import type { JobDto, PublishSharedDto, SharedItemDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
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
  /** 공용: 내가 올림. */
  mine?: boolean;
  /** 공용: 올린 사람 열쇠(SHARE-009 5, 프로필과 잇는다). */
  author?: string;
  /** 공용: 댓글 수(SHARE-010 5). */
  comments?: number;
  /** 공용: 전체 좋아요 수와 내가 눌렀는지(SHARE-012 2). */
  likes?: number;
  liked?: boolean;
  /** 참여자 내 그림: 그 결과를 만든 값(「설정값도 함께」). */
  settings?: Record<string, unknown>;
  /** 공용: 민감한 콘텐츠(SHARE-006 5a, 흐리게 가려 보인다). */
  sensitive?: boolean;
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

/** SHARE-006: 공용 갤러리(피드). 방장·참여자는 api만 다르다. */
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
  mine: s.mine,
  author: s.author,
  comments: s.comments,
  likes: s.likes ?? 0,
  liked: s.liked ?? false,
  ...(s.settings ? { settings: s.settings } : {}),
  ...(s.sensitive ? { sensitive: true } : {}),
});

/** 공용 항목의 올린 사람(SSoT): 내 것 「나」, 닉네임 없음 = 방장. key는 사람을 세는 데 쓴다. */
export function author(p: Photo): { kind: 'me' | 'host' | 'member'; key: string; label: string } {
  if (p.mine) return { kind: 'me', key: p.author ?? '@me', label: t('gallery.shared.me') };
  if (p.by === undefined) return { kind: 'host', key: p.author ?? '@host', label: t('gallery.shelf.host') };
  return { kind: 'member', key: p.author ?? p.by, label: p.by };
}
/** 공용 머리 요약: 몇 장·몇 명. O(n). */
/** 함께 보낸 프롬프트(없거나 빈 글이면 undefined). */
export function photoPrompt(p: Photo): string | undefined {
  const v = p.settings?.prompt;
  return typeof v === 'string' && v.trim() ? v : undefined;
}
/** SHARE-006 2·3: 올리기 본문 정본. 그림만, 「설정값도 함께」를 고른 때만 프롬프트. 동의는 카드가 막는다. */
/** PublishCard가 고른 것: 「설정값도 함께」·「민감한 콘텐츠」. */
export interface PublishChoice {
  withSettings: boolean;
  sensitive: boolean;
}
export function publishBody(image: Uint8Array, settings: Photo['settings'], choice: PublishChoice): PublishSharedDto {
  const prompt = choice.withSettings ? settings?.prompt : undefined;
  return {
    image,
    agreed: true,
    ...(choice.sensitive ? { sensitive: true } : {}),
    ...(typeof prompt === 'string' && prompt ? { settings: { prompt } } : {}),
  };
}

/** SHARE-008: 참여자 내 그림. 봉인본을 받아 이 기기 열쇠로 풀어 그린다(host에는 평문이 없다). */
export async function openMine(id: string): Promise<Uint8Array> {
  const key = await deviceKey.get();
  if (!key) throw new NeedsKey();
  return openSealed(key, await memberApi.sealed(id));
}
/** SHARE-008: 봉인을 푼 실행 값. 깨졌거나 모양이 다르면 빈 값(그림은 그대로 보인다). */
export function runSettings(plain: Uint8Array): { prompt?: string; values?: Record<string, unknown> } {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(plain));
    if (!v || typeof v !== 'object') return {};
    const { prompt, values } = v as Record<string, unknown>;
    return {
      ...(typeof prompt === 'string' ? { prompt } : {}),
      ...(values && typeof values === 'object' ? { values: values as Record<string, unknown> } : {}),
    };
  } catch {
    return {};
  }
}
/** 그 작업에 실제로 쓴 값(없으면 host가 준 이름표). */
async function usedSettings(j: JobDto): Promise<Record<string, unknown>> {
  const key = await deviceKey.get();
  const got = key
    ? runSettings(await openSealed(key, await memberApi.settings(j.id)).catch(() => new Uint8Array()))
    : {};
  return { prompt: j.prompt, ...got };
}
export const mineSource = (jobs: readonly JobDto[]): PhotoSource => ({
  key: `mine:${jobs.map((j) => `${j.id}${j.assetIds.length}`).join()}`,
  list: async () =>
    (
      await Promise.all(
        jobs
          .filter((j) => j.assetIds.length)
          .map(async (j) => {
            const settings = await usedSettings(j).catch(() => ({ prompt: j.prompt }));
            const prompt = typeof settings.prompt === 'string' ? settings.prompt : j.prompt;
            return j.assetIds.map((id) => ({ id, createdAt: j.createdAt, alt: altText(prompt), settings }));
          }),
      )
    ).flat(),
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
