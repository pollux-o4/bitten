import { expect, test } from 'vitest';
import { firestoreRateStore } from './firestore.ts';

const tokenUrl = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

// 가짜 fetch로 Firestore REST 문서 형식 왕복만 확인(네트워크·GCP 불필요).
test('iss_001_firestore_round_trip', async () => {
  const docs = new Map<string, string>();
  const fake = (async (url: string, init?: RequestInit) => {
    if (url === tokenUrl) {
      expect(new Headers(init?.headers).get('Metadata-Flavor')).toBe('Google');
      return Response.json({ access_token: 't', expires_in: 3600 });
    }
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

test('iss_001_firestore_metadata_http_error', async () => {
  const fake: typeof fetch = async () => new Response('404 Not Found', { status: 404 });
  const store = firestoreRateStore({ projectId: 'p', fetch: fake });
  await expect(store.load('42')).rejects.toThrow('firestore metadata token HTTP 404');
});
