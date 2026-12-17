import { describe, expect, it } from 'vitest';
import { memoryRateStore } from './issue.ts';
import { createWaitlistHandler, firestoreWaitlistStore, memoryWaitlistStore } from './waitlist.ts';

describe('ISS-001 waitlist', () => {
  it('iss_003_waitlist_register_dedupe_and_count', async () => {
    const store = memoryWaitlistStore();
    const handler = createWaitlistHandler({
      store,
      rateStore: memoryRateStore(),
      allowedOrigin: 'https://bitten.example',
      now: () => 1_700_000_000_000,
    });

    const first = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'User@Example.com ', consent: true }),
      ip: '1.2.3.4',
      origin: 'https://bitten.example',
    });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ ok: true });

    const dup = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'user@example.com', consent: true }),
      ip: '1.2.3.4',
      origin: 'https://bitten.example',
    });
    expect(dup.status).toBe(200);
    expect(dup.body).toEqual({ ok: true, duplicate: true });

    const count = await handler({
      method: 'GET',
      pathname: '/waitlist/count',
      ip: '1.2.3.4',
      origin: 'https://bitten.example',
    });
    expect(count.status).toBe(200);
    expect(count.body).toEqual({ count: 1 });
  });

  it('iss_003_waitlist_validation_and_rate_limit', async () => {
    let nowMs = 1_700_000_000_000;
    const handler = createWaitlistHandler({
      store: memoryWaitlistStore(),
      rateStore: memoryRateStore(),
      now: () => nowMs,
    });

    const noConsent = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'a@example.com' }),
      ip: '10.0.0.1',
    });
    expect(noConsent.status).toBe(400);

    const badEmail = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'not-an-email', consent: true }),
      ip: '10.0.0.1',
    });
    expect(badEmail.status).toBe(400);

    for (let i = 0; i < 3; i += 1) {
      const ok = await handler({
        method: 'POST',
        pathname: '/waitlist',
        rawBody: JSON.stringify({ email: `u${i}@example.com`, consent: true }),
        ip: '10.0.0.1',
      });
      expect(ok.status).toBe(200);
    }

    const limited = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'u5@example.com', consent: true }),
      ip: '10.0.0.1',
    });
    expect(limited.status).toBe(429);

    nowMs += 61_000;
    const afterWindow = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'u5@example.com', consent: true }),
      ip: '10.0.0.1',
    });
    expect(afterWindow.status).toBe(200);
  });

  it('iss_003_waitlist_cors_and_firestore', async () => {
    const docs = new Map<string, unknown>();
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('metadata.google.internal')) {
        return new Response(JSON.stringify({ access_token: 'fake-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes('?pageSize=')) {
        return new Response(JSON.stringify({ documents: [...docs.values()] }), { status: 200 });
      }
      const key = url.split('/').pop() ?? '';
      if (init?.method === 'PATCH') {
        docs.set(key, JSON.parse(String(init.body ?? '{}')));
        return new Response(JSON.stringify({ name: key }), { status: 200 });
      }
      if (!docs.has(key)) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify(docs.get(key)), { status: 200 });
    };

    const store = firestoreWaitlistStore({ projectId: 'demo-proj', fetch: fakeFetch });
    const handler = createWaitlistHandler({
      store,
      rateStore: memoryRateStore(),
      allowedOrigin: 'https://allowed.example',
    });

    const preflightOk = await handler({
      method: 'OPTIONS',
      pathname: '/waitlist',
      ip: '1.1.1.1',
      origin: 'https://allowed.example',
    });
    expect(preflightOk.status).toBe(204);
    expect(preflightOk.headers['access-control-allow-origin']).toBe('https://allowed.example');

    const preflightOther = await handler({
      method: 'OPTIONS',
      pathname: '/waitlist',
      ip: '1.1.1.1',
      origin: 'https://other.example',
    });
    expect(preflightOther.status).toBe(204);
    expect(preflightOther.headers['access-control-allow-origin']).toBeUndefined();

    const saved = await handler({
      method: 'POST',
      pathname: '/waitlist',
      rawBody: JSON.stringify({ email: 'fs@example.com', consent: true }),
      ip: '1.1.1.1',
      origin: 'https://allowed.example',
    });
    expect(saved.status).toBe(200);
    expect(await store.count()).toBe(1);
  });
});
