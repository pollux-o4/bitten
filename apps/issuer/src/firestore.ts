// ISS-001 운영 저장소: Firestore REST. Cloud Run 서비스 계정 토큰(메타데이터 서버)으로 접근해 클라이언트 패키지 없이 쓴다.
import type { RateStore } from './issue.ts';

type Fetch = typeof fetch;
const METADATA_TOKEN = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

export function firestoreRateStore({ projectId, fetch: f = fetch }: { projectId: string; fetch?: Fetch }): RateStore {
  const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/issuer-rate`;
  let cached = { token: '', until: 0 };
  const auth = async () => {
    if (Date.now() < cached.until) return cached.token;
    const res = await f(METADATA_TOKEN, { headers: { 'Metadata-Flavor': 'Google' } });
    if (!res.ok) throw new Error(`firestore metadata token HTTP ${res.status}`);
    const { access_token, expires_in } = (await res.json()) as { access_token: string; expires_in: number };
    cached = { token: access_token, until: Date.now() + (expires_in - 60) * 1000 };
    return access_token;
  };
  const call = async (userId: string, init: RequestInit = {}) => {
    const res = await f(`${base}/${encodeURIComponent(userId)}`, {
      ...init,
      headers: { authorization: `Bearer ${await auth()}`, 'content-type': 'application/json' },
    });
    if (!res.ok && res.status !== 404) throw new Error(`firestore ${res.status}`);
    return res;
  };

  return {
    load: async (userId) => {
      const res = await call(userId);
      if (res.status === 404) return [];
      const doc = (await res.json()) as {
        fields?: { times?: { arrayValue?: { values?: { integerValue: string }[] } } };
      };
      return (doc.fields?.times?.arrayValue?.values ?? []).map((v) => Number(v.integerValue));
    },
    save: async (userId, times) => {
      const values = times.map((t) => ({ integerValue: String(t) }));
      await call(userId, { method: 'PATCH', body: JSON.stringify({ fields: { times: { arrayValue: { values } } } }) });
    },
  };
}
