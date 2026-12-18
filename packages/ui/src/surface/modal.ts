import { onMounted, onUnmounted, type Ref } from 'vue';
import { createModalStack, FOCUSABLE, wrapFocus } from './modal-core';

interface Modal {
  root: Ref<HTMLElement | undefined>;
  onKey(e: KeyboardEvent): void;
}
const stack = createModalStack<Modal>();
let listening = false;
function dispatch(e: KeyboardEvent) {
  stack.top()?.onKey(e);
}

/**
 * 대화상자 공통 동작 하나(SSoT): Esc 닫기, 포커스 가두기, 닫히면 원래 자리로, 뒤 배경 스크롤 잠금.
 * trap:false는 옆 화면을 계속 쓰는 비모달 시트(Esc만 맨 위 규칙을 따른다).
 * 화면마다 따로 짜던 키 처리를 대신한다. 추가 키는 keys로 받는다(Strategy).
 */
export function useModal(
  root: Ref<HTMLElement | undefined>,
  opts: {
    close(): void;
    keys?: Record<string, () => void>;
    lockScroll?: boolean;
    trap?: boolean;
    initialFocus?: () => HTMLElement | undefined;
  },
) {
  let before: Element | null = null;
  let off = () => {};
  const modal: Modal = {
    root,
    onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        opts.close();
        return;
      }
      if (e.key === 'Tab' && opts.trap !== false && root.value) {
        const f = [...root.value.querySelectorAll<HTMLElement>(FOCUSABLE)];
        const next = wrapFocus(f.indexOf(document.activeElement as HTMLElement), f.length, e.shiftKey);
        if (next !== undefined) {
          e.preventDefault();
          f[next]?.focus();
        }
        return;
      }
      const fn = opts.keys?.[e.key];
      if (fn && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        fn();
      }
    },
  };
  onMounted(() => {
    before = document.activeElement;
    off = stack.push(modal);
    if (!listening) {
      addEventListener('keydown', dispatch);
      listening = true;
    }
    // 막대 자리는 base.css(넓은 폭 both-edges)가 유일한 원본: 덮어쓰면 한쪽 자리가 빠져 뒤 화면이 흔들린다(UI-007).
    if (opts.lockScroll) document.documentElement.style.overflow = 'hidden';
    if (opts.trap !== false)
      (opts.initialFocus?.() ?? root.value?.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true });
  });
  onUnmounted(() => {
    off();
    if (stack.size === 0) {
      removeEventListener('keydown', dispatch);
      listening = false;
    }
    if (opts.lockScroll) document.documentElement.style.overflow = '';
    if (opts.trap !== false) (before as HTMLElement | null)?.focus?.({ preventScroll: true });
  });
}
