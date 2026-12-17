// SHARE-016

import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const OWNER_PAIR_TTL_MS = 2 * 60_000;
const SECRET_BYTES = 32;

/** 방장 기기 토큰의 해시만 담는 곳. host는 store로 이어 재시작에도 남긴다. */
interface OwnerTokenStore {
  has(hash: string): boolean;
  add(hash: string): void;
  clear(): void;
}

export interface OwnerPairingDeps {
  now: () => number;
  random: (n: number) => Uint8Array;
  tokens?: OwnerTokenStore;
}

const OWNER_COOKIE = 'bitten_owner';
export const ownerCookie = (token: string, extra = '') =>
  `${OWNER_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/${extra}`;
export const ownerTokenOf = (headers: IncomingMessage['headers']): string | undefined =>
  (headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim().split('='))
    .find(([k]) => k === OWNER_COOKIE)?.[1] || undefined;

export type OwnerPairIssueResult = { code: string; expiresAt: number } | { error: 'forbidden' };
export type OwnerPairClaimResult = { token: string } | { error: 'invalid' | 'expired' | 'used' };

export interface OwnerPairing {
  issue(fromLoopback: boolean): OwnerPairIssueResult;
  claim(code: string): OwnerPairClaimResult;
  verify(token: string): boolean;
  revokeAll(): void;
}

interface PairCodeRecord {
  expiresAt: number;
  used: boolean;
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

const toBase64Url = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url');

export function createOwnerPairing({ now, random, tokens = new Set<string>() }: OwnerPairingDeps): OwnerPairing {
  const codes = new Map<string, PairCodeRecord>();
  /** 만료·사용된 코드는 발급 때 치운다(코드 표가 무한히 자라지 않게). */
  const sweep = () => {
    const t = now();
    for (const [k, r] of codes) if (r.used || t >= r.expiresAt) codes.delete(k);
  };

  return {
    issue(fromLoopback: boolean): OwnerPairIssueResult {
      if (!fromLoopback) return { error: 'forbidden' };
      sweep();
      const code = toBase64Url(random(SECRET_BYTES));
      const expiresAt = now() + OWNER_PAIR_TTL_MS;
      codes.set(sha256(code), { expiresAt, used: false });
      return { code, expiresAt };
    },

    claim(code: string): OwnerPairClaimResult {
      if (!code) return { error: 'invalid' };
      const record = codes.get(sha256(code));
      if (!record) return { error: 'invalid' };
      if (record.used) return { error: 'used' };
      if (now() >= record.expiresAt) return { error: 'expired' };
      record.used = true;
      const token = toBase64Url(random(SECRET_BYTES));
      tokens.add(sha256(token));
      return { token };
    },

    verify(token: string): boolean {
      if (!token) return false;
      return tokens.has(sha256(token));
    },

    revokeAll(): void {
      codes.clear();
      tokens.clear();
    },
  };
}
