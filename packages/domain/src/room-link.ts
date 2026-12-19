// SHARE-018: 방 연결 순수 판정(요청 서명 정본·시각/nonce·정책·한도·배정·안전 번호).
import {
  type MemberQuota,
  type QuotaTally,
  type QuotaUse,
  type QuotaVerdict,
  quotaVerdict,
  tallyQuota,
} from './quota.ts';

export const LINK_CLOCK_SKEW_MS = 5 * 60 * 1000;
export const LINK_NONCE_TTL_MS = 10 * 60 * 1000;
export const DEFAULT_LINK_QUOTA: LinkQuota = { maxRuns: 20, per: 'day', maxQueued: 2 };

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function canonicalLinkRequest(
  method: string,
  path: string,
  bodyHash: string,
  ts: number,
  nonce: string,
): string {
  return `${method.toUpperCase()}\n${path}\n${ts}\n${nonce}\n${bodyHash}`;
}

export function linkClockOk(ts: number, now: number): boolean {
  return Number.isFinite(ts) && Math.abs(now - ts) <= LINK_CLOCK_SKEW_MS;
}

export function linkNonceFresh(seenAt: number | undefined, now: number): boolean {
  return seenAt === undefined || now - seenAt >= LINK_NONCE_TTL_MS;
}

export type LinkTimingVerdict = 'ok' | 'link.clock' | 'link.replay';

export function linkRequestTimingVerdict(ts: number, seenAt: number | undefined, now: number): LinkTimingVerdict {
  if (!linkClockOk(ts, now)) return 'link.clock';
  if (!linkNonceFresh(seenAt, now)) return 'link.replay';
  return 'ok';
}

export type LinkPolicyStatus = 'pending-in' | 'pending-out' | 'active' | 'broken';

export interface LinkPolicyInput {
  readonly enabled: boolean;
  readonly funnel: boolean;
  readonly status?: LinkPolicyStatus | undefined;
  readonly method: string;
  readonly path: string;
}

export type LinkPolicyVerdict =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly httpStatus: 401 | 403 | 503;
      readonly code: 'link.forbidden' | 'link.disabled' | 'link.unknownRoom' | 'link.keyMismatch' | 'link.notActive';
    };

export const LinkPolicy = {
  isLinkPath(path: string): boolean {
    return path === '/api/link' || path.startsWith('/api/link/');
  },
  admit(input: LinkPolicyInput): LinkPolicyVerdict {
    const method = input.method.toUpperCase();
    if (!LinkPolicy.isLinkPath(input.path)) return { ok: false, httpStatus: 403, code: 'link.forbidden' };
    if (!input.enabled || input.funnel) return { ok: false, httpStatus: 503, code: 'link.disabled' };
    if (method === 'POST' && input.path === '/api/link/requests') return { ok: true };
    if (input.status === undefined) return { ok: false, httpStatus: 401, code: 'link.unknownRoom' };
    if (input.status === 'broken') return { ok: false, httpStatus: 401, code: 'link.keyMismatch' };
    if (input.status === 'pending-in' || input.status === 'pending-out') {
      const allowedPending =
        (method === 'GET' && input.path.startsWith('/api/link/requests/')) ||
        (method === 'DELETE' && input.path === '/api/link/connection');
      return allowedPending ? { ok: true } : { ok: false, httpStatus: 403, code: 'link.notActive' };
    }
    return { ok: true };
  },
} as const;

export interface LinkQuota extends MemberQuota {
  readonly maxQueued?: number | undefined;
}

export interface LinkQuotaUse extends QuotaUse {
  readonly status: 'queued' | 'running' | 'done' | 'failed' | 'canceled';
}

export type LinkQuotaVerdict = QuotaVerdict | 'queueFull';

export function tallyLinkQuota(quota: LinkQuota | undefined, uses: Iterable<LinkQuotaUse>, now: number): QuotaTally {
  const counted: QuotaUse[] = [];
  for (const u of uses) {
    if (u.status === 'failed' || u.status === 'canceled') continue;
    counted.push(u);
  }
  return tallyQuota(quota, counted, now);
}

export function linkQuotaVerdict(
  quota: LinkQuota | undefined,
  used: QuotaTally,
  queued: number,
  now: number,
  want = 1,
): LinkQuotaVerdict {
  const base = quotaVerdict(quota, used, now, want);
  if (base !== 'ok') return base;
  if (quota?.maxQueued !== undefined && queued + want > quota.maxQueued) return 'queueFull';
  return 'ok';
}

export interface LocalEngineCandidate {
  readonly id: string;
  readonly role?: 'main' | 'worker' | undefined;
  readonly available: boolean;
  readonly waiting: number;
}

export interface LinkCandidate {
  readonly id: string;
  readonly status: LinkPolicyStatus;
  readonly reachable: boolean;
  readonly quotaOk: boolean;
  readonly published: readonly string[];
  readonly waiting: number;
}

export type PickedTarget =
  | { readonly kind: 'local'; readonly id: string }
  | { readonly kind: 'link'; readonly id: string };

function pickLocalEngines(
  engines: readonly LocalEngineCandidate[],
  maxLocalWaiting: number,
): { best?: LocalEngineCandidate; fallback?: LocalEngineCandidate } {
  let best: LocalEngineCandidate | undefined;
  let fallback: LocalEngineCandidate | undefined;
  for (const e of engines) {
    if (e.role === 'worker' || !e.available) continue;
    if (!fallback || e.waiting < fallback.waiting) fallback = e;
    if (e.waiting <= maxLocalWaiting && (!best || e.waiting < best.waiting)) best = e;
  }
  return { ...(best ? { best } : {}), ...(fallback ? { fallback } : {}) };
}

function pickBestLink(links: readonly LinkCandidate[], workflowId: string): LinkCandidate | undefined {
  let best: LinkCandidate | undefined;
  for (const l of links) {
    if (l.status !== 'active' || !l.reachable || !l.quotaOk) continue;
    if (!l.published.includes(workflowId)) continue;
    if (!best || l.waiting < best.waiting) best = l;
  }
  return best;
}

export function pickTarget(
  engines: readonly LocalEngineCandidate[],
  links: readonly LinkCandidate[],
  workflowId: string,
  maxLocalWaiting = Number.POSITIVE_INFINITY,
): PickedTarget | undefined {
  const { best, fallback } = pickLocalEngines(engines, maxLocalWaiting);
  if (best) return { kind: 'local', id: best.id };
  const bestLink = pickBestLink(links, workflowId);
  if (bestLink) return { kind: 'link', id: bestLink.id };
  return fallback ? { kind: 'local', id: fallback.id } : undefined;
}

const TEN_30 = 10n ** 30n;

export async function safetyNumber(fpA: string, fpB: string): Promise<string> {
  const joined = fpA <= fpB ? `${fpA}${fpB}` : `${fpB}${fpA}`;
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(joined)));
  let bits = 0n;
  for (let i = 0; i < 12; i += 1) {
    bits = (bits << 8n) | BigInt(digest[i] ?? 0);
  }
  bits = (bits << 4n) | BigInt((digest[12] ?? 0) >> 4);
  return (bits % TEN_30).toString().padStart(30, '0');
}
