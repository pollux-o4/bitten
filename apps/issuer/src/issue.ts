// ISS-001 · 베타 라이선스 발급. Discord 역할만 보고 판정하고, 개인키로 LIC-001 형식 토큰을 서명한다.
// 전송(Discord 봇)은 이 함수를 부르기만 한다 — 판정·서명·횟수 제한은 여기 한 곳.
import { createPrivateKey, type KeyObject, sign } from 'node:crypto';
import type { LicenseBody } from '@bitten/contracts';

export const TOKEN_MS = 35 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const PER_DAY = 3;

export interface ClaimRequest {
  readonly userId: string;
  readonly roles: readonly string[];
}
export type ClaimResult = { token: string; expiresAt: number } | { rejected: 'no-role' | 'rate' };

export function createIssuer({
  privateKeyPem,
  roleId,
  now = Date.now,
}: {
  privateKeyPem: string;
  roleId: string;
  now?: () => number;
}) {
  // .env 한 줄 보관을 위해 PEM 또는 base64 DER(pkcs8)를 받는다.
  const key: KeyObject = privateKeyPem.includes('BEGIN')
    ? createPrivateKey(privateKeyPem)
    : createPrivateKey({ key: Buffer.from(privateKeyPem, 'base64'), format: 'der', type: 'pkcs8' });
  const recent = new Map<string, number[]>(); // 사용자 → 24시간 안 발급 시각(최대 3개라 공간 O(사용자))

  return ({ userId, roles }: ClaimRequest): ClaimResult => {
    if (!roles.includes(roleId)) return { rejected: 'no-role' };
    const t = now();
    const within = (recent.get(userId) ?? []).filter((at) => t - at < DAY_MS);
    if (within.length >= PER_DAY) return { rejected: 'rate' };
    recent.set(userId, [...within, t]);
    const expiresAt = t + TOKEN_MS;
    const body: LicenseBody = { plan: 'pro', holder: `discord:${userId}`, issuedAt: t, expiresAt };
    const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
    return { token: `${encoded}.${sign(null, Buffer.from(encoded), key).toString('base64url')}`, expiresAt };
  };
}
