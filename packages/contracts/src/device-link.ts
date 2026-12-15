import * as v from 'valibot';

// SHARE-012: 이 PC 기기 공유 링크. 손님은 bitten 주소에 닿기 전에 이 링크로 공유를 먼저 받는다.
const DEVICE_LINK_HOSTS: ReadonlySet<string> = new Set(['login.tailscale.com']);
export const DEVICE_LINK_MAX = 512;
export type DeviceLink = { ok: string | undefined } | { rejected: 'invalid' };
/** 빈 값은 지움(ok: undefined). https + Tailscale 로그인 호스트만. web(입력 판정)과 host(400)가 같은 함수를 쓴다. */
export function deviceLink(raw: string): DeviceLink {
  const s = raw.trim();
  if (!s) return { ok: undefined };
  if (s.length > DEVICE_LINK_MAX) return { rejected: 'invalid' };
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && DEVICE_LINK_HOSTS.has(u.hostname) ? { ok: u.href } : { rejected: 'invalid' };
  } catch {
    return { rejected: 'invalid' };
  }
}
export const ShareDeviceLinkDto = v.strictObject({ url: v.pipe(v.string(), v.maxLength(DEVICE_LINK_MAX)) });
