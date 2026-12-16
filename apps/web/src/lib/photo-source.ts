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

export interface PhotoSource {
  readonly key: string;
  list(): Promise<Photo[]>;
  src(p: Photo): Promise<string> | string;
}

export const heldSource = (name: string, items: readonly Photo[], src: (id: string) => string): PhotoSource => ({
  key: `${name}:${items.map((p) => p.id).join()}`,
  list: async () => [...items],
  src: (p) => src(p.id),
});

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
