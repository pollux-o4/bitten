import { expect, test } from 'vitest';
import { firestoreRateStore } from './firestore.ts';

// 가짜 fetch로 Firestore REST 문서 형식 왕복만 확인(네트워크·GCP 불필요).
test('iss_001_firestore_round_trip', async () => {
  const docs = new Map<string, string>();
  const fake = (async (url: string, init?: RequestInit) => {
    if (url.includes('metadata')) return Response.json({ access_token: 't', expires_in: 3600 });
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer t');
    if (init?.method === 'PATCH') docs.set(url, String(init.body));
    const doc = docs.get(url);
    return doc ? new Response(doc) : new Response('', { status: 404 });
  }) as typeof fetch;
  const store = firestoreRateStore({ projectId: 'p', fetch: fake });
  expect(await store.load('42')).toEqual([]);
  await store.save('42', [1, 2]);
  expect(await store.load('42')).toEqual([1, 2]);
});
