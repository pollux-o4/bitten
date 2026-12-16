// NOTI-002: 실제 전송기 — 헤더(RFC 8030·8292)와 응답 코드 해석.
import { NOTIFY_RULES } from '@bitten/contracts';
import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../store.ts';
import { createHttpPushPort } from './sender.ts';

const sub = {
  id: 's1',
  createdAt: 0,
  who: 'owner',
  endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
  keys: {
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  },
  kinds: [],
};
const payload = { v: 1, kind: 'job.done', ref: 'j1', at: 1 } as const;

const send = (reply: () => Promise<Response>) => {
  const fetch = vi.fn((_url: string, _init?: RequestInit) => reply());
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const port = createHttpPushPort({
    store: createMemoryStore(),
    now: () => 1_700_000_000_000,
    fetch: fetch as unknown as typeof globalThis.fetch,
  });
  return { fetch, result: port.send(sub, payload, NOTIFY_RULES['job.done']) };
};

describe('noti_002_sender', () => {
  it('noti_002_sender_headers_and_status', async () => {
    const ok = send(async () => new Response(null, { status: 201 }));
    expect(await ok.result).toBe('ok');
    const init = ok.fetch.mock.calls[0]?.[1] as RequestInit & { headers: Record<string, string> };
    expect(init.headers['Content-Encoding']).toBe('aes128gcm');
    expect(init.headers.Authorization).toMatch(/^vapid t=.+, k=.+/);
    expect(init.headers.TTL).toBe(String(NOTIFY_RULES['job.done'].ttl));
    expect(init.headers.Topic).toHaveLength(32);
    expect(await send(async () => new Response(null, { status: 410 })).result).toBe('gone');
    expect(await send(async () => new Response(null, { status: 500 })).result).toBe('failed');
    expect(await send(async () => Promise.reject(new Error('net'))).result).toBe('failed');
  });
});
