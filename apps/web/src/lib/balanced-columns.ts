import { onScopeDispose, type Ref, ref, watch } from 'vue';

/** 결과 열에서 무대(첫 자식)를 뺀 나머지 높이: 실패 알림 등. 무대의 대기 여백(marginBottom)도 무대 몫. */
const restOf = (out: HTMLElement, stage: HTMLElement) =>
  out.offsetHeight - stage.offsetHeight - Number.parseFloat(getComputedStyle(stage).marginBottom || '0');

/**
 * 홈 2열: 만들기 열(첫 자식)과 결과 열(둘째 자식)이 나란히 서면 결과 무대가 채울 높이(px)를 준다.
 * 한 열로 쌓이면 0(무대 본래 비율).
 */
export function useBalancedColumns(root: Ref<HTMLElement | undefined>) {
  const fill = ref(0);
  let ro: ResizeObserver | undefined;
  const measure = () => {
    const [form, out] = root.value ? [...root.value.children] : [];
    if (!(form instanceof HTMLElement && out instanceof HTMLElement)) return;
    const stage = out.firstElementChild;
    const side = form.offsetTop === out.offsetTop && form.offsetLeft !== out.offsetLeft;
    const next =
      side && stage instanceof HTMLElement ? Math.max(0, Math.round(form.offsetHeight - restOf(out, stage))) : 0;
    if (Math.abs(next - fill.value) > 1) fill.value = next;
  };
  watch(
    root,
    (el) => {
      ro?.disconnect();
      if (!el || typeof ResizeObserver === 'undefined') return;
      ro = new ResizeObserver(measure);
      ro.observe(el);
      for (const c of el.children) ro.observe(c);
      measure();
    },
    { flush: 'post' },
  );
  onScopeDispose(() => ro?.disconnect());
  return fill;
}
