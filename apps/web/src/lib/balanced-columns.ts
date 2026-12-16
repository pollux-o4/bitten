import { onScopeDispose, ref, watch } from 'vue';

/** 나란히 선 두 열에서 늘일 칸(slot)이 채울 높이. 한 열로 쌓이면 0(칸 본래 비율). */
export function columnFill(lead: HTMLElement, column: HTMLElement, slot: HTMLElement): number {
  const side = lead.offsetTop === column.offsetTop && lead.offsetLeft !== column.offsetLeft;
  if (!side) return 0;
  // 열에서 칸을 뺀 나머지(알림 등). 칸의 대기 여백(marginBottom)은 칸 몫.
  const rest = column.offsetHeight - slot.offsetHeight - Number.parseFloat(getComputedStyle(slot).marginBottom || '0');
  return Math.max(0, Math.round(lead.offsetHeight - rest));
}

/** 두 열 바닥 맞추기: 앞 열(lead) 높이에 맞춰 옆 열의 칸이 늘 높이(px). 크기가 바뀔 때만 다시 잰다. */
export function useBalancedColumns(
  els: () => { lead: HTMLElement | undefined; column: HTMLElement | undefined; slot: Element | null | undefined },
) {
  const fill = ref(0);
  let ro: ResizeObserver | undefined;
  const measure = () => {
    const { lead, column, slot } = els();
    if (!(lead && column && slot instanceof HTMLElement)) return;
    const next = columnFill(lead, column, slot);
    if (Math.abs(next - fill.value) > 1) fill.value = next;
  };
  watch(
    () => [els().lead, els().column] as const,
    ([lead, column]) => {
      ro?.disconnect();
      if (!(lead && column) || typeof ResizeObserver === 'undefined') return;
      ro = new ResizeObserver(measure);
      ro.observe(lead);
      ro.observe(column);
      measure();
    },
    { flush: 'post' },
  );
  onScopeDispose(() => ro?.disconnect());
  return fill;
}
