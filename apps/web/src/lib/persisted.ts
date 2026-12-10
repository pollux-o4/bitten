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
