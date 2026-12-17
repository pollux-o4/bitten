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

interface SecretRepository<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  delete(key: string): void;
  clear(): void;
}

const createMemoryRepo = <T>(): SecretRepository<T> => {
  const map = new Map<string, T>();
  return {
    get: (k) => map.get(k),
    set: (k, v) => {
      map.set(k, v);
    },
    delete: (k) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
};

const adaptTokenStore = (store: OwnerTokenStore): SecretRepository<true> => ({
  get: (k) => (store.has(k) ? true : undefined),
  set: (k) => store.add(k),
  delete: () => {},
  clear: () => store.clear(),
});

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
  const codes = createMemoryRepo<PairCodeRecord>();
  const tokenRepo = adaptTokenStore(tokens);
  const queue: Array<{ key: string; expiresAt: number }> = [];
  let head = 0;

  /** 만료 시각 순 큐에서 지난 항목만 O(1) 분할상환으로 치운다. */
  const sweep = (t: number) => {
    for (let item = queue[head]; item && item.expiresAt <= t; item = queue[++head]) {
      codes.delete(item.key);
    }
    if (head > 1024 && head * 2 >= queue.length) {
      queue.splice(0, head);
      head = 0;
    }
  };

  return {
    issue(fromLoopback: boolean): OwnerPairIssueResult {
      if (!fromLoopback) return { error: 'forbidden' };
      const t = now();
      sweep(t);
      const code = toBase64Url(random(SECRET_BYTES));
      const key = sha256(code);
      const expiresAt = t + OWNER_PAIR_TTL_MS;
      codes.set(key, { expiresAt, used: false });
      queue.push({ key, expiresAt });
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
      tokenRepo.set(sha256(token), true);
      return { token };
    },

    verify(token: string): boolean {
      if (!token) return false;
      return tokenRepo.get(sha256(token)) === true;
    },

    revokeAll(): void {
      codes.clear();
      queue.length = 0;
      head = 0;
      tokenRepo.clear();
    },
  };
}
