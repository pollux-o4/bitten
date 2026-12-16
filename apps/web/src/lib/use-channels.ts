// SHARE-013 8~14: 피드 채널 상태(목록·남은 개수·고른 채널)와 관리 동작.
import type { ChannelDto, CreateChannelDto } from '@bitten/contracts';
import { type Ref, ref } from 'vue';
import { feedErrorCopy } from './post-draft';
import { hostFeedApi, type SharedGalleryApi } from './share-api';

export function useChannels(api: Ref<SharedGalleryApi>, onPostsChanged: () => Promise<void>) {
  const channels = ref<ChannelDto[]>([]);
  const remaining = ref<number | null>(null);
  const current = ref<string | undefined>();
  const busy = ref(false);
  const error = ref<string>();

  async function load(): Promise<void> {
    try {
      const res = await api.value.channels();
      channels.value = res.channels;
      remaining.value = res.remaining;
      if (current.value && !res.channels.some((c) => c.id === current.value)) current.value = undefined;
    } catch {
      // 닫힌 방·Pro 만료면 빈 목록 유지.
    }
  }
  async function run(fn: () => Promise<unknown>): Promise<void> {
    busy.value = true;
    error.value = undefined;
    try {
      await fn();
      await load();
    } catch (err) {
      error.value = feedErrorCopy(err);
    } finally {
      busy.value = false;
    }
  }
  return {
    channels,
    remaining,
    current,
    busy,
    error,
    load,
    nameOf: (id?: string) => (id ? channels.value.find((c) => c.id === id)?.name : undefined),
    create: (dto: CreateChannelDto) => run(() => api.value.createChannel(dto)),
    update: (id: string, dto: CreateChannelDto) => run(() => api.value.updateChannel(id, dto)),
    reorder: (ids: string[]) => run(() => hostFeedApi.reorderChannels(ids)),
    remove: (id: string) =>
      run(async () => {
        await api.value.removeChannel(id);
        if (current.value === id) current.value = undefined;
        await onPostsChanged();
      }),
  };
}
