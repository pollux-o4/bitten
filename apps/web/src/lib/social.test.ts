import type { CommentDto, ThreadDto } from '@bitten/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import type { SharedGalleryApi } from './share-api';
import { useComments, useMessages } from './social';

const flush = async () => {
  await Promise.resolve();
  await nextTick();
  await Promise.resolve();
};

const memStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', memStorage());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('share_010_comments_and_messages', () => {
  it('share_010_useComments_loads_sends_and_rolls_back_failed_remove', async () => {
    const initial: CommentDto[] = [{ id: 'c1', author: 'alice', text: 'hi', at: 1, mine: true, removable: true }];
    const api = ref({
      comments: vi.fn(async () => [...initial]),
      addComment: vi.fn(async (_id: string, text: string) => ({ id: 'c2', author: 'alice', text, at: 2, mine: true })),
      removeComment: vi.fn(async () => {}),
    } as unknown as SharedGalleryApi);
    const item = ref<string | undefined>('post-1');

    const scope = effectScope();
    const comments = scope.run(() => useComments(api, item));
    if (!comments) throw new Error('expected comments');
    await flush();
    expect(comments.list.value).toHaveLength(1);

    // Rejected empty text returns false
    expect(await comments.send('   ')).toBe(false);
    // Valid text posts and appends
    expect(await comments.send('nice')).toBe(true);
    expect(comments.list.value).toHaveLength(2);

    // Remove failure reloads list
    vi.mocked(api.value.removeComment).mockRejectedValueOnce(new Error('fail'));
    await comments.remove('c1');
    expect(comments.list.value).toHaveLength(1);

    // Clearing target clears list
    item.value = undefined;
    await flush();
    expect(comments.list.value).toEqual([]);
    await comments.remove('c1');
    scope.stop();
  });

  it('share_011_useMessages_loads_threads_handles_locked_outbox_and_polling', async () => {
    const threadRow: ThreadDto = {
      with: 'bob',
      unread: 2,
      last: { id: 'm1', at: 10, mine: false } as ThreadDto['last'],
    };
    const api = ref({
      threads: vi.fn(async () => [threadRow]),
      thread: vi.fn(async () => []),
      dmKeys: vi.fn(async () => ({ mine: [], theirs: [] })),
      send: vi.fn(async () => ({ id: 'm2', at: 20 })),
    } as unknown as SharedGalleryApi);
    const withKey = ref<string | undefined>(undefined);
    const device = {
      pick: vi.fn(async () => 'locked' as const),
    };

    const scope = effectScope();
    const dm = scope.run(() => useMessages(api, withKey, device as never));
    if (!dm) throw new Error('expected dm');
    await dm.loadThreads();
    expect(dm.threads.value).toHaveLength(1);
    expect(dm.unread.value).toBe(2);

    // Open conversation with partner who has no keys
    withKey.value = 'bob';
    await dm.chat.load();
    expect(dm.locked.value).toBe(true);
    expect(dm.noKeys.value).toBe(true);

    // Sending puts message in outbox, fails (locked/noKeys), can be retried and discarded
    dm.chat.send('hello');
    const outId = dm.chat.lines.value[0]?.id ?? '';
    await dm.chat.retry(outId);
    expect(dm.chat.lines.value.some((l) => l.state === 'failed')).toBe(true);
    dm.chat.discard(outId);
    expect(dm.chat.lines.value).toHaveLength(0);

    // Accept resets changed flag
    await dm.accept();
    expect(dm.changed.value).toBe(false);

    // Polling tick refreshes active thread
    await vi.advanceTimersByTimeAsync(3000);
    expect(api.value.thread).toHaveBeenCalled();

    scope.stop();
  });
});
