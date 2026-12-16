// UI-012
import type { AttachmentDto, JobDto, PublishPostDto, PublishSharedDto, SharedItemDto } from '@bitten/contracts';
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
  by?: string | undefined;
  removable?: boolean;
  mine?: boolean;
  author?: string;
  comments?: number;
  likes?: number;
  liked?: boolean;
  settings?: Record<string, unknown>;
  sensitive?: boolean;
  body?: string;
  attachments?: AttachmentDto[];
  channel?: string;
  pinned?: boolean;
}

// SHARE-005 9
class NeedsKey extends Error {}

/** 다음 쪽 위치: 마지막으로 받은 id(커서)와 받은 수(커서가 지워졌을 때의 offset). */
interface PageAt {
  after: string;
  offset: number;
}
export interface PhotoSource {
  readonly key: string;
  /** 있으면 한 쪽 크기. 없으면 list가 한 번에 전부 준다. */
  readonly page?: number;
  list(at?: PageAt): Promise<Photo[]>;
  src(p: Photo): Promise<string> | string;
}

export const heldSource = (name: string, items: readonly Photo[], src: (id: string) => string): PhotoSource => ({
  key: `${name}:${items.map((p) => p.id).join()}`,
  list: async () => [...items],
  src: (p) => src(p.id),
});

/** 피드 한 쪽: 첫 화면을 채우고 남는 정도(서버는 쪽만 훑고 쪽만 센다). */
const FEED_PAGE = 12;
/** 피드 한 쪽. 채널을 고르면 서버가 거른다(받은 쪽 안에서 거르면 아직 안 온 옛 글이 빠진다). */
export const sharedSource = (api: SharedGalleryApi, channel?: string): PhotoSource => ({
  key: channel === undefined ? 'shared' : `shared#${channel}`,
  page: FEED_PAGE,
  list: async (at) =>
    (await api.list({ order: 'new', limit: FEED_PAGE, ...(channel === undefined ? {} : { channel }), ...at })).map(
      sharedPhoto,
    ),
  src: (p) => api.fileUrl(p.id),
});
/** 한 사람 글만(프로필 격자 3칸 × 4줄 한 쪽). 피드에 아직 안 온 옛 글도 그 사람 것은 다 닿는다. */
const PROFILE_PAGE = 12;
export const authorSource = (api: SharedGalleryApi, author: string): PhotoSource => ({
  key: `shared:${author}`,
  page: PROFILE_PAGE,
  list: async (at) => (await api.list({ order: 'new', limit: PROFILE_PAGE, author, ...at })).map(sharedPhoto),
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
  ...(s.body !== undefined ? { body: s.body } : {}),
  ...(s.attachments ? { attachments: s.attachments } : {}),
  ...(s.channel !== undefined ? { channel: s.channel } : {}),
  ...(s.pinned ? { pinned: true } : {}),
});

export function author(p: Photo): { kind: 'me' | 'host' | 'member'; key: string; label: string } {
  if (p.mine) return { kind: 'me', key: p.author ?? '@me', label: t('gallery.shared.me') };
  if (p.by === undefined) return { kind: 'host', key: p.author ?? '@host', label: t('gallery.shelf.host') };
  return { kind: 'member', key: p.author ?? p.by, label: p.by };
}
export function photoPrompt(p: Photo): string | undefined {
  const v = p.settings?.prompt;
  return typeof v === 'string' && v.trim() ? v : undefined;
}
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
/** SHARE-013: 그림 1장 올리기도 publishPost 계약으로 보낸다. */
export function publishPostBody(image: Uint8Array, settings: Photo['settings'], choice: PublishChoice): PublishPostDto {
  const prompt = choice.withSettings ? settings?.prompt : undefined;
  return {
    body: '',
    attachments: [
      {
        type: 'image/png',
        bytes: new Uint8Array(image),
        ...(typeof prompt === 'string' && prompt ? { settings: { prompt } } : {}),
      },
    ],
    agreed: true,
    ...(choice.sensitive ? { sensitive: true } : {}),
  };
}

// SHARE-008
export async function openMine(id: string): Promise<Uint8Array> {
  const key = await deviceKey.get();
  if (!key) throw new NeedsKey();
  return openSealed(key, await memberApi.sealed(id));
}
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

/** 다음 쪽 상태: 더 있음 · 부르는 중 · 끝 · 실패(다시 시도). */
export type MorePhase = 'idle' | 'loading' | 'done' | 'failed';

export function usePhotoList(source: Ref<PhotoSource>) {
  const phase = ref<ShelfPhase>('loading');
  const more = ref<MorePhase>('done');
  const items = ref<Photo[]>([]);
  const srcs = ref<Record<string, string | null>>({});
  let made: string[] = [];
  // 늦게 온 응답이 새로 고친 목록에 섞이지 않게 부를 때마다 판을 올린다.
  let gen = 0;
  // 받은 id 모음: 쪽을 붙일 때 겹침 검사가 쪽 크기만큼만 든다.
  let ids = new Set<string>();
  const release = () => {
    for (const u of made) URL.revokeObjectURL(u);
    made = [];
  };
  /** 새로 받은 것만 주소를 만든다: 쪽마다 O(쪽), 앞서 받은 칸은 다시 열지 않는다. */
  async function resolve(s: PhotoSource, fresh: readonly Photo[]): Promise<boolean> {
    const results = await Promise.allSettled(fresh.map(async (p) => s.src(p)));
    if (results.some((r) => r.status === 'rejected' && r.reason instanceof NeedsKey)) return false;
    results.forEach((r, i) => {
      const id = fresh[i]?.id ?? '';
      srcs.value[id] = r.status === 'fulfilled' ? r.value : null;
      if (r.status === 'fulfilled' && r.value.startsWith('blob:')) made.push(r.value);
    });
    return true;
  }
  const rest = (s: PhotoSource, got: number): MorePhase => (s.page && got >= s.page ? 'idle' : 'done');
  async function load(s: PhotoSource): Promise<void> {
    const my = ++gen;
    phase.value = 'loading';
    let got: Photo[];
    try {
      got = await s.list();
    } catch (err) {
      if (my !== gen) return;
      phase.value = err instanceof ApiError && err.code === 'plan.proRequired' ? 'closed' : 'failed';
      return;
    }
    if (my !== gen) return;
    release();
    srcs.value = {};
    items.value = got;
    ids = new Set(got.map((p) => p.id));
    if (!(await resolve(s, got))) {
      phase.value = 'locked';
      return;
    }
    more.value = rest(s, got.length);
    phase.value = 'ready';
  }
  const canMore = () => phase.value === 'ready' && (more.value === 'idle' || more.value === 'failed');
  /** 다음 쪽. 이미 부르는 중·끝이면 아무것도 안 한다(스크롤 이벤트가 몰려도 요청 하나). */
  async function loadMore(): Promise<void> {
    const s = source.value;
    const last = items.value.at(-1);
    if (!canMore() || !last) return;
    const my = gen;
    more.value = 'loading';
    let got: Photo[];
    try {
      got = await s.list({ after: last.id, offset: items.value.length });
    } catch {
      if (my === gen) more.value = 'failed';
      return;
    }
    if (my !== gen) return;
    // 커서를 못 찾아 offset으로 온 쪽에는 이미 받은 것이 섞일 수 있다.
    const fresh = got.filter((p) => !ids.has(p.id));
    for (const p of fresh) ids.add(p.id);
    items.value.push(...fresh);
    await resolve(s, fresh);
    if (my === gen) more.value = rest(s, got.length);
  }
  watch(
    () => source.value.key,
    () => void load(source.value),
    { immediate: true },
  );
  if (getCurrentInstance()) onBeforeUnmount(release);
  return { phase, items, srcs, more, loadMore, reload: () => load(source.value) };
}
