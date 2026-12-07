// HOST-004: 엔진으로 등록할 주소의 허용 정책. 사용자 LAN·이 PC의 ComfyUI는 허용하고,
// 클라우드 메타데이터·링크 로컬·자기 자신(host)처럼 ComfyUI일 수 없는 곳은 막는다(SSRF).
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export type LookupFn = (hostname: string) => Promise<readonly string[]>;

export const defaultLookup: LookupFn = async (hostname) =>
  (await dnsLookup(hostname, { all: true, verbatim: true })).map((a) => a.address);

const BLOCKED_NAMES = new Set(['metadata.google.internal', 'metadata', 'instance-data']);

/** 연결할 수 없는 대역: 미지정·링크 로컬(메타데이터 169.254.169.254 포함)·멀티캐스트. */
export function isBlockedAddress(address: string): boolean {
  const a = address.toLowerCase().replace(/^::ffff:/, '');
  if (isIP(a) === 4) {
    const [p0 = 0, p1 = 0] = a.split('.').map(Number);
    return p0 === 0 || (p0 === 169 && p1 === 254) || p0 >= 224;
  }
  if (isIP(a) === 6) {
    return a === '::' || /^fe[89ab]/.test(a) || a.startsWith('ff') || a.startsWith('fd00:ec2::');
  }
  return true;
}

const isLoopback = (address: string) => {
  const a = address.toLowerCase().replace(/^::ffff:/, '');
  return a === '::1' || a.startsWith('127.');
};

/** 허용되면 undefined, 아니면 사용자에게 보여 줄 이유. */
export async function checkEngineUrl(
  raw: string,
  opts: { lookup: LookupFn; selfPort?: number | undefined },
): Promise<string | undefined> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return '주소 형식이 올바르지 않아요.';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'http:// 또는 https:// 주소여야 해요.';
  if (url.username || url.password) return '주소에 아이디·비밀번호를 넣을 수 없어요.';
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (BLOCKED_NAMES.has(host)) return '이 주소에는 연결할 수 없어요.';
  let addresses: readonly string[];
  try {
    addresses = isIP(host) ? [host] : await opts.lookup(host);
  } catch {
    return '주소를 찾을 수 없어요.';
  }
  if (!addresses.length || addresses.some(isBlockedAddress)) return '이 주소에는 연결할 수 없어요.';
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (opts.selfPort && port === opts.selfPort && addresses.some(isLoopback)) {
    return 'bitten 자신의 주소예요. ComfyUI 주소를 넣어 주세요.';
  }
  return undefined;
}
