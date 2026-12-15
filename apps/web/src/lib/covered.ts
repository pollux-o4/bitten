import { onScopeDispose, type Ref, ref, watch } from 'vue';

/** 전환(transition) 없이 지금 클래스·인라인 값 그대로일 때의 높이: 면이 멈춤으로 움직이는 중이면 내려앉을 높이. */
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

/**
 * 아래에서 떠 있는 면(over, 바텀시트)이 칸(under, 캔버스)의 아래쪽을 덮는 높이(px). over가 없으면 0.
 * settled는 지도 맞춤·따라가기용으로 한 번만 바뀐다(live는 매 프레임, 면 위 조작부용):
 * 면이 멈춤으로 움직이기 시작하면 내려앉을 높이로 바로(지도가 시트와 함께 한 번 움직인다), 손으로 끄는 중이면 settleMs 동안 멈춘 뒤.
 * 첫 값과 면이 사라질 때는 바로 들어가 처음 그릴 때 지도가 두 번 맞춰지지 않는다.
 */
export function useCoveredBottom(under: Ref<Element | undefined>, over: Ref<Element | undefined>, settleMs = 150) {
  const settled = ref(0);
  /** 지금 이 순간 덮는 높이: 끄는 중·움직이는 중에도 매 프레임. 면 위에 얹힌 조작부가 면과 함께 움직이는 데 쓴다. */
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
  /** 멈춤이 바뀐 순간(클래스·인라인 값): 높이가 움직이기 전, 같은 그리기 전에 내려앉을 높이를 알린다(노드 따라가기와 한 번에 그려지게). */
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
