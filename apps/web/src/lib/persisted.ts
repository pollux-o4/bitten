import { ref, watch } from 'vue';

/** localStorage에 기억하는 문자열 하나(펼친 폴더 등). 읽기 실패면 기본값. */
export function usePersisted(key: string, fallback: string) {
  let first = fallback;
  try {
    first = localStorage.getItem(key) ?? fallback;
  } catch {
    // 저장소를 못 쓰면 기본값으로 시작한다.
  }
  const value = ref(first);
  watch(value, (v) => {
    try {
      localStorage.setItem(key, v);
    } catch {
      // 기억 실패는 화면 동작에 영향 없다.
    }
  });
  return value;
}

export type DeviceStore = Pick<Storage, 'getItem' | 'setItem'>;
/** 기기 저장소(키 하나에 JSON 하나, 테스트는 메모리). 못 쓰는 환경이면 undefined: 기억 없이 화면은 그대로 돈다. */
export function deviceStore(): DeviceStore | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}
export function readJson<T>(store: DeviceStore | undefined, key: string, fallback: T, ok: (v: unknown) => v is T): T {
  try {
    const v: unknown = JSON.parse(store?.getItem(key) ?? 'null');
    return ok(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
export function writeJson(store: DeviceStore | undefined, key: string, value: unknown): void {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    // 기억 실패는 이번 화면 동작에 영향 없다.
  }
}
