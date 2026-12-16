<script setup lang="ts">
import { t } from '../copy';
import './glass.css';
import { computed, ref } from 'vue';
import { rubber, snapDetent } from './detent';

export type Detent = 0 | 1 | 2;
const props = defineProps<{ label: string; floating?: boolean; edge?: boolean }>();
const detent = defineModel<Detent>('detent', { default: 0 });
const NAMES = [t('sheet.detent.peek'), t('sheet.detent.half'), t('sheet.detent.full')] as const;

const sheet = ref<HTMLElement>();
function heights() {
  const el = sheet.value;
  if (!el) return [0, 0, 0];
  const probe = el.cloneNode(false) as HTMLElement;
  probe.style.cssText = 'visibility:hidden;transition:none';
  el.after(probe);
  const h = (['d0', 'd1', 'd2'] as const).map((d) => {
    probe.className = `${el.className.replace(/\bd\d\b/, '')} ${d}`;
    return probe.offsetHeight;
  });
  probe.remove();
  return h;
}

let drag:
  | { id: number; from: number; h0: number; y: number; t: number; v: number; moved: boolean; h: number[] }
  | undefined;
function down(e: PointerEvent) {
  if (props.floating || drag || e.button !== 0 || !sheet.value) return;
  drag = {
    id: e.pointerId,
    from: e.clientY,
    h0: sheet.value.offsetHeight,
    y: 0,
    t: e.timeStamp,
    v: 0,
    moved: false,
    h: heights(),
  };
  (e.currentTarget as Element).setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  const el = sheet.value;
  if (!el || e.pointerId !== drag?.id) return;
  const y = drag.from - e.clientY;
  const dt = e.timeStamp - drag.t;
  if (dt > 0) drag.v = (y - drag.y) / dt;
  drag.y = y;
  drag.t = e.timeStamp;
  if (Math.abs(y) > 4) drag.moved = true;
  el.style.transition = 'none';
  el.style.height = `${rubber(drag.h0 + y, drag.h[0] ?? 0, drag.h[2] ?? 0)}px`;
}
function up(e: PointerEvent) {
  const el = sheet.value;
  if (!el || e.pointerId !== drag?.id) return;
  const { moved, t, v, h } = drag;
  drag = undefined;
  const now = el.offsetHeight;
  el.style.transition = '';
  el.style.height = '';
  if (!moved) detent.value = ((detent.value + 1) % 3) as Detent;
  // 멈췄다가 놓으면 관성 튕김 미적용
  else detent.value = snapDetent(h, now, e.timeStamp - t > 80 ? 0 : v) as Detent;
}
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowUp' && detent.value < 2) detent.value = (detent.value + 1) as Detent;
  else if (e.key === 'ArrowDown' && detent.value > 0) detent.value = (detent.value - 1) as Detent;
  else return;
  e.preventDefault();
}
const cls = computed(() => (props.floating ? 'float' : `dock d${detent.value}${props.edge ? ' edge' : ''}`));
</script>
<template>
  <aside ref="sheet" class="dsheet glass thick" :class="cls" :aria-label="label">
    <button v-if="!floating" type="button" class="grab" :aria-label="t('sheet.detent.label', { label, detent: NAMES[detent] ?? '' })" aria-keyshortcuts="ArrowUp ArrowDown"
      @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="key"><i /></button>
    <slot />
  </aside>
</template>
<style scoped>
.dsheet{box-sizing:border-box;display:flex;flex-direction:column;min-height:0;border-radius:var(--r-sheet);overflow:hidden}
.float{height:100%}
.dock{position:fixed;left:8px;right:8px;bottom:var(--sheet-floor);z-index:20;max-width:640px;margin:0 auto;
  transition:height var(--dur-slow) var(--ease-out);contain:layout paint}
.d0{height:30dvh}
.d1{height:48dvh}
.d2{height:calc(100dvh - var(--shell-top) - var(--sheet-floor))}
.dock.edge{left:0;right:0;bottom:0;border-bottom-left-radius:0;border-bottom-right-radius:0;border-bottom:0;padding-bottom:env(safe-area-inset-bottom)}
.edge.d2{height:calc(100dvh - var(--shell-top))}
.grab{flex:none;display:grid;justify-items:center;align-items:start;height:var(--touch);margin-bottom:-18px;position:relative;z-index:1;width:100%;padding:9px 0 0;border:0;background:none;cursor:grab;touch-action:none}
.grab i{width:36px;height:5px;border-radius:var(--r-pill);background:var(--ink-muted);opacity:.45;transition:opacity var(--dur-fast)}
.grab:focus-visible i{opacity:.8}
@media (hover:hover){.grab:hover i{opacity:.8}}
.grab:focus-visible{outline:none}
</style>
