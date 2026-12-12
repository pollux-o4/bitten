// 브라우저 쪽 설정 값: 엔진 주소 정규화와 기본 엔진 선택. host는 늘 화면을 보낸 곳(origin)이다.
type StorageLike = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

function resolveStorage(s?: StorageLike): StorageLike | undefined {
  if (s) return s;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** http:// 또는 https:// 주소만 허용하고 끝의 슬래시(/)를 모두 제거한다. */
export function normalizeEngineUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  // 스킴 없이 넣은 `host:port`는 http로 본다(ComfyUI·tailnet 주소는 대개 http). 다른 스킴은 거절.
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) return undefined;
  const withScheme = hasScheme ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return undefined;
  }
}

const PRIMARY_ENGINE_KEY = 'bitten.primaryEngine';

export function getPrimaryEngine(s?: StorageLike): string {
  return resolveStorage(s)?.getItem(PRIMARY_ENGINE_KEY) || 'auto';
}

export function setPrimaryEngine(id: string, s?: StorageLike): void {
  const store = resolveStorage(s);
  if (!store) return;
  store.setItem(PRIMARY_ENGINE_KEY, id || 'auto');
}
