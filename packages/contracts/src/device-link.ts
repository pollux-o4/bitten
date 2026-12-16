// SHARE-014: 이 PC 기기 공유 링크. 손님은 bitten 주소에 닿기 전에 이 링크로 공유를 먼저 받는다.
import * as v from 'valibot';

const DEVICE_LINK_HOSTS: ReadonlySet<string> = new Set(['login.tailscale.com']);
export const DEVICE_LINK_MAX = 512;
/** 규칙 결과는 다른 칸 규칙(roomTag·memberName)과 같은 모양. 빈 값 ok: '' = 지움. */
export type DeviceLink = { ok: string } | { rejected: 'invalid' };

const isTailscaleLink = (s: string) => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && DEVICE_LINK_HOSTS.has(u.hostname) ? u.href : undefined;
  } catch {
    return undefined;
  }
};
/** https + Tailscale 로그인 호스트만. web(입력 판정)과 host(400)가 같은 함수를 쓴다. O(길이). */
export function deviceLink(raw: string): DeviceLink {
  const s = raw.trim();
  if (!s) return { ok: '' };
  const href = s.length <= DEVICE_LINK_MAX ? isTailscaleLink(s) : undefined;
  return href ? { ok: href } : { rejected: 'invalid' };
}
export const ShareDeviceLinkDto = v.strictObject({ url: v.pipe(v.string(), v.maxLength(DEVICE_LINK_MAX)) });
