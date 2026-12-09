/**
 * 겹친 대화상자의 순수 규칙(DOM 없음). 키는 맨 위 하나만 받는다(뷰어 위 시트에서 Esc는 시트만 닫는다).
 */
export function createModalStack<T>() {
  const stack: T[] = [];
  return {
    push(m: T) {
      stack.push(m);
      return () => {
        const i = stack.lastIndexOf(m);
        if (i >= 0) stack.splice(i, 1);
      };
    },
    top: (): T | undefined => stack[stack.length - 1],
    get size() {
      return stack.length;
    },
  };
}

/** Tab 순환: 현재 위치 i(밖이면 -1)에서 다음 포커스 칸. 끝에서 처음으로, 처음에서 끝으로 돈다. O(1). */
export function wrapFocus(i: number, count: number, back: boolean): number | undefined {
  if (count === 0) return undefined;
  if (i < 0) return back ? count - 1 : 0;
  if (back && i === 0) return count - 1;
  if (!back && i === count - 1) return 0;
  return undefined; // 가운데는 브라우저 기본 이동에 맡긴다
}

export const FOCUSABLE =
  'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
