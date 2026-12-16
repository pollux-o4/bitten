// ISS-001
import { createLicenseSigner } from '@bitten/contracts/license-token';

// ISS-001 2 · LIC-001 8
const TOKEN_MS = 31 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const PER_DAY = 3;

export interface ClaimRequest {
  readonly userId: string;
  readonly roles: readonly string[];
}
export type ClaimResult = { token: string; expiresAt: number } | { rejected: 'no-role' | 'rate' };

/** 사용자별 최근 발급 시각. 서버리스 인스턴스는 사라지므로 운영 저장소는 밖(Firestore)에 둔다. */
export interface RateStore {
  load(userId: string): Promise<readonly number[]>;
  save(userId: string, times: readonly number[]): Promise<void>;
}

export function memoryRateStore(): RateStore {
  const times = new Map<string, readonly number[]>();
  return {
    load: async (userId) => times.get(userId) ?? [],
    save: async (userId, t) => {
      times.set(userId, t);
    },
  };
}

export function createIssuer({
  privateKeyPem,
  roleId,
  store,
  now = Date.now,
}: {
  privateKeyPem: string;
  roleId: string;
  store: RateStore;
  now?: () => number;
}) {
  const signToken = createLicenseSigner(privateKeyPem);

  return async ({ userId, roles }: ClaimRequest): Promise<ClaimResult> => {
    if (!roles.includes(roleId)) return { rejected: 'no-role' };
    const t = now();
    // 24시간 안 기록만 남겨 사용자당 최대 3개. 동시 요청 경합은 하루 1~2회 초과 허용으로 감수(쓰기 1회로 단순 유지).
    const within = (await store.load(userId)).filter((at) => t - at < DAY_MS);
    if (within.length >= PER_DAY) return { rejected: 'rate' };
    await store.save(userId, [...within, t]);
    const expiresAt = t + TOKEN_MS;
    return { token: signToken({ plan: 'pro', holder: `discord:${userId}`, issuedAt: t, expiresAt }), expiresAt };
  };
}
