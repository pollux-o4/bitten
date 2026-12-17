// UI-012: 바뀌지 않는 봉인 바이트(결과·실행 설정)를 기기에 둔다. 다시 와도 망을 타지 않는다.
// 봉인본이라 기기 열쇠 없이는 못 연다. 나가기·로그아웃 때 통째로 지운다.
const STORE = 'bitten-sealed-v1';
const memo = new Map<string, Promise<Uint8Array>>();
const open = () =>
  typeof caches === 'undefined' ? Promise.resolve(undefined) : caches.open(STORE).catch(() => undefined);

/** 같은 열쇠는 한 번만 받는다: 메모리 → Cache Storage → 망. 실패는 남기지 않는다. */
export function keptBytes(key: string, fetch: () => Promise<Uint8Array>): Promise<Uint8Array> {
  const hit = memo.get(key);
  if (hit) return hit;
  const url = `/__kept/${encodeURIComponent(key)}`;
  const got = (async () => {
    const store = await open();
    const stored = await store?.match(url);
    if (stored) return new Uint8Array(await stored.arrayBuffer());
    const bytes = await fetch();
    void store?.put(url, new Response(new Uint8Array(bytes))).catch(() => undefined);
    return bytes;
  })();
  memo.set(key, got);
  got.catch(() => memo.delete(key));
  return got;
}

export async function forgetKept(): Promise<void> {
  memo.clear();
  if (typeof caches !== 'undefined') await caches.delete(STORE).catch(() => false);
}

/** 영구 삭제한 것은 기기 사본도 지운다. */
export async function dropKept(keys: readonly string[]): Promise<void> {
  const store = await open();
  for (const k of keys) memo.delete(k);
  await Promise.all(keys.map((k) => store?.delete(`/__kept/${encodeURIComponent(k)}`)));
}
