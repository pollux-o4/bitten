// ISS-001 대기자 등록: 이메일·동의 검증, IP 분당 5회 제한, 단일 출처 CORS. 이메일 원문은 로그에 남기지 않는다.
import { createHash } from 'node:crypto';
import { firestoreCollection } from './firestore.ts';
import type { RateStore } from './issue.ts';

const MINUTE_MS = 60 * 1000;
const PER_MINUTE = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface WaitlistStore {
  has(email: string): Promise<boolean>;
  add(email: string, createdAt: number): Promise<void>;
  count(): Promise<number>;
}

export function memoryWaitlistStore(): WaitlistStore {
  const entries = new Map<string, number>();
  return {
    has: async (email) => entries.has(email),
    add: async (email, createdAt) => {
      entries.set(email, createdAt);
    },
    count: async () => entries.size,
  };
}

export function firestoreWaitlistStore({
  projectId,
  fetch: f = fetch,
}: {
  projectId: string;
  fetch?: typeof fetch;
}): WaitlistStore {
  const call = firestoreCollection({ projectId, collection: 'issuer-waitlist', fetch: f });
  const docId = (email: string) => createHash('sha256').update(email).digest('hex');

  return {
    has: async (email) => (await call(`/${docId(email)}`)).status !== 404,
    add: async (email, createdAt) => {
      await call(`/${docId(email)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fields: {
            email: { stringValue: email },
            createdAt: { integerValue: String(createdAt) },
          },
        }),
      });
    },
    count: async () => {
      const res = await call('?pageSize=1000');
      if (res.status === 404) return 0;
      const data = (await res.json()) as { documents?: unknown[] };
      return data.documents?.length ?? 0;
    },
  };
}

function corsHeaders(origin: string | undefined, allowedOrigin: string | undefined): Record<string, string> {
  if (!allowedOrigin || !origin || origin !== allowedOrigin) return {};
  return {
    'access-control-allow-origin': allowedOrigin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'Origin',
  };
}

function parseEmail(rawBody: string): { ok: true; email: string } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: false, error: 'invalid-json' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'invalid-body' };
  const { email, consent } = parsed as { email?: unknown; consent?: unknown };
  if (consent !== true) return { ok: false, error: 'consent-required' };
  if (typeof email !== 'string') return { ok: false, error: 'invalid-email' };
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    return { ok: false, error: 'invalid-email' };
  }
  return { ok: true, email: normalized };
}

async function consumeRate(rateStore: RateStore, ip: string, t: number): Promise<boolean> {
  const rateKey = `waitlist-ip:${ip || 'unknown'}`;
  const within = (await rateStore.load(rateKey)).filter((at) => t - at < MINUTE_MS);
  if (within.length >= PER_MINUTE) return false;
  await rateStore.save(rateKey, [...within, t]);
  return true;
}

async function registerEmail(
  store: WaitlistStore,
  rateStore: RateStore,
  rawBody: string | null | undefined,
  ip: string,
  t: number,
): Promise<{ status: number; body: unknown }> {
  if (rawBody === null || rawBody === undefined) return { status: 413, body: { error: 'payload-too-large' } };
  if (!(await consumeRate(rateStore, ip, t))) return { status: 429, body: { error: 'rate' } };
  const parsed = parseEmail(rawBody);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  if (await store.has(parsed.email)) return { status: 200, body: { ok: true, duplicate: true } };
  await store.add(parsed.email, t);
  return { status: 200, body: { ok: true } };
}

export function createWaitlistHandler({
  store,
  rateStore,
  allowedOrigin,
  now = Date.now,
}: {
  store: WaitlistStore;
  rateStore: RateStore;
  allowedOrigin?: string | undefined;
  now?: () => number;
}) {
  return async ({
    method,
    pathname,
    rawBody,
    ip,
    origin,
  }: {
    method: string;
    pathname: string;
    rawBody?: string | null;
    ip: string;
    origin?: string | undefined;
  }): Promise<{ status: number; body?: unknown; headers: Record<string, string> }> => {
    const headers = corsHeaders(origin, allowedOrigin);
    if (method === 'OPTIONS') return { status: 204, headers };
    if (method === 'GET' && pathname === '/waitlist/count') {
      return { status: 200, body: { count: await store.count() }, headers };
    }
    if (method !== 'POST' || pathname !== '/waitlist') {
      return { status: 405, body: { error: 'method' }, headers };
    }
    const result = await registerEmail(store, rateStore, rawBody, ip, now());
    return { ...result, headers };
  };
}
