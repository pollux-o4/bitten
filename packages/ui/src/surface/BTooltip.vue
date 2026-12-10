<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { needsTip } from './tooltip';

/**
 * Surface: 도움말 풍선 하나(앱에 한 번만 둔다). 브라우저 기본 title 대신 요소에 data-tip을 적으면 여기서 띄운다.
 * 마우스를 잠깐 올리거나 키보드로 옮겨 왔을 때만. 하나가 떠 있던 직후면 다음 것은 기다림·움직임 없이 바로 바뀐다.
 */
const WAIT = 500;
const WARM = 300;
const GAP = 8;
const tip = ref<HTMLElement>();
const text = ref('');
const instant = ref(false);
let on: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let closedAt = Number.NEGATIVE_INFINITY;

function hide() {
  clearTimeout(timer);
  on = undefined;
  if (!tip.value?.matches(':popover-open')) return;
  tip.value.hidePopover();
  closedAt = performance.now();
}
async function show(el: HTMLElement) {
  text.value = el.dataset.tip ?? '';
  await nextTick();
  const t = tip.value;
  if (on !== el || !el.isConnected || !t) return;
  t.showPopover();
  const r = el.getBoundingClientRect();
  const left = Math.min(Math.max(GAP, r.left + r.width / 2 - t.offsetWidth / 2), innerWidth - t.offsetWidth - GAP);
  const below = r.bottom + GAP;
  const up = below + t.offsetHeight > innerHeight - GAP;
  t.style.left = `${left}px`;
  t.style.top = `${up ? r.top - GAP - t.offsetHeight : below}px`;
  t.style.transformOrigin = `${r.left + r.width / 2 - left}px ${up ? '100%' : '0'}`;
}
function aim(el: HTMLElement | null | undefined, wait: number) {
  if (el === on) return;
  hide();
  if (!el || !needsTip(el)) return;
  on = el;
  instant.value = performance.now() - closedAt < WARM;
  timer = setTimeout(() => void show(el), instant.value ? 0 : wait);
}
const over = (e: PointerEvent) => {
  if (e.pointerType === 'mouse') aim((e.target as Element).closest<HTMLElement>('[data-tip]'), WAIT);
};
const focus = (e: FocusEvent) => {
  const el = e.target as HTMLElement;
  if (el.matches(':focus-visible'))
    aim(el.closest<HTMLElement>('[data-tip]') ?? el.querySelector<HTMLElement>('[data-tip]'), WAIT);
};
const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();

onMounted(() => {
  document.addEventListener('pointerover', over);
  document.addEventListener('pointerdown', hide);
  document.addEventListener('focusin', focus);
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', key);
  document.addEventListener('scroll', hide, { capture: true, passive: true });
});
onUnmounted(() => {
  hide();
  document.removeEventListener('pointerover', over);
  document.removeEventListener('pointerdown', hide);
  document.removeEventListener('focusin', focus);
  document.removeEventListener('focusout', hide);
  document.removeEventListener('keydown', key);
  document.removeEventListener('scroll', hide, { capture: true });
});
</script>
<template>
  <div ref="tip" popover="manual" role="tooltip" class="tip" :class="{ instant }">{{ text }}</div>
</template>
<style scoped>
.tip{position:fixed;inset:auto;margin:0;max-width:min(360px,calc(100vw - 16px));box-sizing:border-box;padding:6px 10px;border:0;border-radius:var(--r-control);background:var(--ink);color:var(--canvas);font-size:var(--fs-footnote);line-height:1.4;font-weight:500;pointer-events:none;overflow-wrap:anywhere;
  opacity:0;transform:scale(.97);transition:opacity var(--dur-fast) var(--ease-out),transform var(--dur-fast) var(--ease-out),display var(--dur-fast) allow-discrete,overlay var(--dur-fast) allow-discrete}
.tip:popover-open{opacity:1;transform:none}
@starting-style{.tip:popover-open{opacity:0;transform:scale(.97)}}
.tip.instant{transition:none}
</style>
