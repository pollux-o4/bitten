<script setup lang="ts">
import './glass.css';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';
import { clamp, isDrag, parseSpot, type Spot, snapSpot } from './float-spot';

/**
 * Surface: 화면 구석에 떠 있는 단추 하나가 그 자리에서 패널로 자라난다.
 * 넓은 화면 = 오른쪽 아래 떠 있는 카드 · 좁은 화면 = 아래에서 올라오는 시트(뒤 흐림).
 * 열리면 패널 안 첫 [data-autofocus]에 포커스, 닫히면 단추로 돌려준다. Esc·바깥 누름으로 닫는다.
 * 단추는 채팅 버블처럼 끌어 옮긴다: 손가락을 1:1로 따라가다 놓으면 가까운 좌우 가장자리에 붙고, 자리는 기기에 남는다.
 * 짧게 누르면(움직임 < DRAG_SLOP) 열기. 위아래는 탭 바 위 ~ 화면 위 여백 사이로 묶는다.
 */
const props = defineProps<{ label: string; openLabel: string; icon: IconName; busy?: boolean }>();
const open = defineModel<boolean>('open', { default: false });
const launcher = ref<HTMLButtonElement>();
const panel = ref<HTMLElement>();

watch(open, async (now) => {
  await nextTick();
  // 터치 기기는 키보드가 대화를 덮지 않게 포커스를 주지 않는다(입력칸을 누를 때 올라옴).
  if (now && matchMedia('(pointer: fine)').matches)
    panel.value?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  else launcher.value?.focus({ preventScroll: true });
});
const SPOT_KEY = 'bitten.floatDock.spot';
const EDGE = 16;
const spot = ref<Spot | null>(parseSpot(localStorage.getItem(SPOT_KEY)));
const drag = ref<{ x: number; y: number } | null>(null);
let start: { px: number; py: number; moved: boolean } | null = null;
let floor = 0; // 탭 바 위(CSS 기본 bottom)

const ceiling = () => window.innerHeight - (launcher.value?.offsetHeight ?? 56) - EDGE - 48;
const clampBottom = (b: number) => clamp(b, floor, ceiling());
function measureFloor() {
  const el = launcher.value;
  if (!el) return;
  const prev = el.style.cssText;
  el.style.cssText = '';
  floor = Number.parseFloat(getComputedStyle(el).bottom) || EDGE;
  el.style.cssText = prev;
}
onMounted(() => {
  measureFloor();
  window.addEventListener('resize', onResize);
});
onUnmounted(() => window.removeEventListener('resize', onResize));
function onResize() {
  measureFloor();
  if (spot.value) spot.value = { ...spot.value, bottom: clampBottom(spot.value.bottom) };
}

function onDown(e: PointerEvent) {
  if (e.button !== 0) return;
  suppressClick = false; // 새 누름: 지난 끌기의 click 막기는 여기서 끝
  start = { px: e.clientX, py: e.clientY, moved: false };
  launcher.value?.setPointerCapture(e.pointerId);
}
function onMove(e: PointerEvent) {
  if (!start) return;
  const dx = e.clientX - start.px;
  const dy = e.clientY - start.py;
  if (!start.moved && !isDrag(dx, dy)) return;
  start.moved = true;
  drag.value = { x: dx, y: dy };
}
function onUp(e: PointerEvent) {
  if (!start) return;
  const moved = start.moved;
  start = null;
  if (!moved) {
    drag.value = null;
    return;
  }
  const rect = launcher.value?.getBoundingClientRect();
  drag.value = null;
  if (!rect) return;
  const next = snapSpot(rect, { width: window.innerWidth, height: window.innerHeight }, floor, ceiling());
  spot.value = next;
  localStorage.setItem(SPOT_KEY, JSON.stringify(next));
  void settle(rect);
  // 끌기 끝의 click은 열기가 아니다.
  e.preventDefault();
  suppressClick = true;
}
let suppressClick = false;
/** FLIP: 놓은 자리에서 새 가장자리 자리로 transform만 움직여 붙는다(레이아웃 속성은 애니메이션하지 않음). */
async function settle(from: DOMRect) {
  await nextTick();
  const el = launcher.value;
  if (!el) return;
  const to = el.getBoundingClientRect();
  el.style.transition = 'none';
  el.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px)`;
  el.getBoundingClientRect();
  el.style.transition = '';
  el.style.transform = '';
}
function onClick() {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  open.value = true;
}
const launchStyle = computed(() => {
  const s: Record<string, string> = {};
  if (spot.value) {
    s.bottom = `${spot.value.bottom}px`;
    if (spot.value.side === 'left') {
      s.left = `max(${EDGE}px, env(safe-area-inset-left))`;
      s.right = 'auto';
    }
  }
  if (drag.value) {
    s.transform = `translate(${drag.value.x}px, ${drag.value.y}px) scale(1.06)`;
    s.transition = 'none';
  }
  return s;
});
const onLeft = computed(() => spot.value?.side === 'left');

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) {
    e.stopPropagation();
    open.value = false;
  }
}
</script>
<template>
  <div class="fd" :class="{ open, left: onLeft }" @keydown="onKey">
    <Transition name="fd-scrim"><div v-if="open" class="scrim" aria-hidden="true" @click="open = false" /></Transition>
    <Transition name="fd-panel">
      <section v-if="open" ref="panel" class="panel glass thick" role="dialog" :aria-label="props.label">
        <div class="grab" aria-hidden="true" />
        <slot />
      </section>
    </Transition>
    <button ref="launcher" type="button" class="launch glass" :class="{ busy, dragging: drag }" :style="launchStyle" :aria-label="openLabel" :aria-expanded="open" :tabindex="open ? -1 : 0"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp" @click="onClick">
      <span class="halo" aria-hidden="true" />
      <span class="face"><slot name="launcher"><BIcon :name="icon" :size="24" /></slot></span>
    </button>
  </div>
</template>
<style scoped>
.fd{position:fixed;inset:auto 0 0 auto;z-index:20;pointer-events:none}
.fd > *{pointer-events:auto}

/* 단추: 탭 바와 같은 유리, 위에 빛 한 겹. 대답 중이면 안쪽 빛이 천천히 숨 쉰다. */
.launch{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:var(--dock);
  width:var(--fab-size);height:var(--fab-size);border-radius:50%;display:grid;place-items:center;padding:0;cursor:pointer;color:var(--tint-ink);overflow:hidden;
  touch-action:none;-webkit-user-select:none;user-select:none;
  transition:transform var(--dur-base) var(--ease-out),opacity var(--dur-fade) var(--ease-out)}
.launch.dragging{box-shadow:0 12px 32px rgb(0 0 0 / .35);cursor:grabbing}
@media (hover:hover) and (pointer:fine){.launch:hover{transform:translateY(-2px) scale(1.04)}}
.launch:active{transform:scale(.96);transition-duration:var(--dur-fast)}
.launch:focus-visible{outline:2px solid var(--tint);outline-offset:3px}
.halo{position:absolute;inset:-30%;background:radial-gradient(circle at 35% 30%,color-mix(in srgb,var(--tint) 34%,transparent),transparent 62%);opacity:.9}
.face{position:relative;display:grid;place-items:center}
.launch.busy .halo{animation:fd-breathe var(--dur-loop) ease-in-out infinite}
.fd.open .launch{opacity:0;transform:scale(.85);pointer-events:none}
@keyframes fd-breathe{50%{opacity:.35;transform:scale(1.15)}}

/* 패널: 좁은 화면은 시트, 넓은 화면은 단추 자리에서 자라는 카드. */
.panel{position:fixed;left:0;right:0;bottom:0;height:min(88dvh,760px);border-radius:var(--r-sheet) var(--r-sheet) 0 0;
  display:flex;flex-direction:column;overflow:hidden;padding-bottom:env(safe-area-inset-bottom);transform-origin:bottom center}
.grab{flex:none;width:36px;height:5px;border-radius:var(--r-photo);background:var(--ink-muted);opacity:.4;margin:8px auto 0}
.scrim{position:fixed;inset:0;background:var(--scrim)}
@media (min-width:768px){
  .launch{right:28px;bottom:calc(20px + env(safe-area-inset-bottom))}
  /* 아래 = 탭 바 위로, 위 = 알림 띠 아래로(BNotice가 알리는 --notice-h, 없으면 0). 어떤 높이에서도 두 막대를 가리지 않는다. */
  .panel{--below:calc(14px + 64px + 12px + env(safe-area-inset-bottom));left:auto;right:24px;bottom:var(--below);width:min(420px,calc(100vw - 48px));--above:calc(12px + env(safe-area-inset-top) + var(--notice-h,0px));height:min(640px,calc(100dvh - var(--below) - var(--above)));border-radius:var(--r-sheet);transform-origin:calc(100% - 28px) calc(100% - 28px)}
  .fd.left .panel{right:auto;left:24px;transform-origin:28px calc(100% - 28px)}
  .grab{display:none}
  .scrim{background:transparent}
}

/* 시트: 자기 높이만큼 아래에서(서랍 곡선), 들어올 때보다 나갈 때 빠르게. 카드: 단추 쪽 모서리에서 0.92 → 1, 0에서 자라지 않는다. */
.fd-panel-enter-active{transition:transform var(--dur-slow) var(--ease-out),opacity var(--dur-fade) var(--ease-out)}
.fd-panel-leave-active{transition:transform var(--dur-fade) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}
.fd-panel-enter-from,.fd-panel-leave-to{transform:translateY(100%)}
@media (min-width:768px){
  .fd-panel-enter-active{transition:transform var(--dur-base) var(--ease-out),opacity var(--dur-fade) var(--ease-out),filter var(--dur-fade) var(--ease-out)}
  .fd-panel-enter-from,.fd-panel-leave-to{opacity:0;transform:translateY(8px) scale(.92);filter:blur(4px)}
}
.fd-scrim-enter-active,.fd-scrim-leave-active{transition:opacity var(--dur-fade) var(--ease-out)}
.fd-scrim-enter-from,.fd-scrim-leave-to{opacity:0}
</style>
