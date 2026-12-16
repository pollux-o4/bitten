import { onScopeDispose, type Ref, ref, watch } from 'vue';

function restingHeight(el: Element) {
  const probe = el.cloneNode(false) as HTMLElement;
  probe.style.transition = 'none';
  probe.style.visibility = 'hidden';
  probe.inert = true;
  el.after(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h;
}

// settled는 시트 전환 시 목표 높이로 즉시 갱신(드래그 중엔 settleMs 후), live는 매 프레임.
export function useCoveredBottom(under: Ref<Element | undefined>, over: Ref<Element | undefined>, settleMs = 150) {
  const settled = ref(0);
  const live = ref(0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  function measure() {
    const u = under.value?.getBoundingClientRect();
    const o = over.value?.getBoundingClientRect();
    const h = u && o?.height ? Math.max(0, Math.round(u.bottom - o.top)) : 0;
    live.value = h;
    clearTimeout(timer);
    if (!u || !o?.height || !over.value) {
      settled.value = h;
      return;
    }
    const rest = restingHeight(over.value);
    const moving = Math.abs(rest - o.height) > 1;
    if (moving || first) {
      first = false;
      settled.value = Math.max(0, Math.round(u.bottom - (o.bottom - rest)));
      return;
    }
    timer = setTimeout(() => (settled.value = h), settleMs);
  }
  const ro = new ResizeObserver(measure);
  // 클래스·스타일 변경 시 애니메이션 전 목표 높이를 즉시 반영
  const mo = new MutationObserver(measure);
  watch(
    [under, over],
    ([u, o]) => {
      ro.disconnect();
      mo.disconnect();
      if (u) ro.observe(u);
      if (o) {
        ro.observe(o);
        mo.observe(o, { attributes: true, attributeFilter: ['class', 'style'] });
      }
      measure();
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    ro.disconnect();
    mo.disconnect();
    clearTimeout(timer);
  });
  return { settled, live };
}
