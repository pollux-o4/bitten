import type { ComfyPort } from '@bitten/domain';

/** "같은 ComfyUI인가"의 정본(HOST-004). 주소 비교와 인스턴스 지문 비교를 이곳 한 군데서 정한다. */

const LOOPBACK = new Set(['localhost', '[::1]', '0.0.0.0']);

/** 같은 서버 판정 키: 스킴·호스트(소문자, 로컬 별칭은 127.0.0.1)·포트·경로, 끝 슬래시 무시. */
function addressKey(url: string): string {
  const trimmed = url.trim();
  try {
    const u = new URL(trimmed);
    if (LOOPBACK.has(u.hostname)) u.hostname = '127.0.0.1';
    return `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

/** 싼 검사: 등록된 주소 중 같은 서버가 있는가. O(n) 문자열 비교. */
export function sameAddress(url: string, registered: readonly string[]): boolean {
  const key = addressKey(url);
  return registered.some((u) => addressKey(u) === key);
}

/**
 * 비싼 검사: 주소가 달라도 같은 프로세스인 엔진이 있는가. 다른 엔진에 병렬로 한 번씩 묻는다
 * (HTTP O(n), 지연은 가장 느린 하나). 응답 없는 엔진은 판정에서 뺀다.
 */
export async function sameInstance(
  instance: string,
  engines: readonly ComfyPort[],
  exceptId: string,
): Promise<boolean> {
  const others = engines.filter((e) => e.id !== exceptId);
  const seen = await Promise.all(
    others.map((e) =>
      e.health().then(
        (h) => h.instance,
        () => undefined,
      ),
    ),
  );
  return seen.includes(instance);
}
