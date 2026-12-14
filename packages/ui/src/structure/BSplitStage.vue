<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type StyleValue } from 'vue';
import BIdleArt from './BIdleArt.vue';
import { type Box, frameOf, idlePieces, naturalHeight } from './split-geometry';

/**
 * Structure:
 * 대기 ↔ 실행 무대(JOB-002). 대기는 비율과 무관한 고정 사각형 하나(전체 폭 4:3)에 그림 한 장.
 * 실행하면 그 사각형이 두 조각으로 나뉘어 두 칸 자리로 스프링 이동한 뒤 칸 내용이 드러나고, 끝나면 사각형으로 돌아옴.
 * 모든 비율 전환이 이 사각형을 거쳐서 칸 배치가 바뀌어도 모양이 튀지 않음. axis x = 나란히(각 span 2), y = 위아래(각 span 4).
 */
const props = withDefaults(defineProps<{ split: boolean; axis?: 'x' | 'y' }>(), { axis: 'x' });
const IDLE_RATIO = 3 / 4;

const stage = ref<HTMLElement>();
const tiles = ref<[Box, Box]>();
const width = ref(0);
/** 첫 측정 전 0 크기에서 자라나는 전환을 막음: 측정이 그려진 다음 프레임부터 움직임. */
const live = ref(false);
let ro: ResizeObserver | undefined;
const box = (el: HTMLElement): Box => ({
  left: el.offsetLeft,
  top: el.offsetTop,
  width: el.offsetWidth,
  height: el.offsetHeight,
});
const measure = () => {
  const el = stage.value;
  const [a, b] = el ? [...el.children] : [];
  if (!(el && a instanceof HTMLElement && b instanceof HTMLElement)) return;
  width.value = el.clientWidth;
  tiles.value = [box(a), box(b)];
};
onMounted(() => {
  const el = stage.value;
  if (!el) return;
  measure();
  requestAnimationFrame(() => requestAnimationFrame(() => (live.value = true)));
  if (typeof ResizeObserver === 'undefined') return;
  ro = new ResizeObserver(measure);
  ro.observe(el);
  for (const c of [...el.children].slice(0, 2)) ro.observe(c);
});
onBeforeUnmount(() => ro?.disconnect());

const idleH = computed(() => width.value * IDLE_RATIO);
const idleBoxes = computed(() => idlePieces(props.axis, width.value, idleH.value, tiles.value));
const ready = computed(() => !!tiles.value && width.value > 0);
const natural = computed(() => (tiles.value ? naturalHeight(tiles.value) : 0));
const stageStyle = computed((): StyleValue => {
  if (!ready.value) return {};
  // 높이를 직접 정하면 칸의 격자 크기 계산이 흔들려서, 제 높이는 두고 아래 여백으로만 대기 사각형 높이를 맞춤.
  return { marginBottom: `${props.split ? 0 : idleH.value - natural.value}px` };
});
const px = (b: Box | undefined): StyleValue =>
  b ? { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` } : {};
const piece = (i: 0 | 1) => (props.split ? tiles.value?.[i] : idleBoxes.value[i]);
const veil = (i: 0 | 1): StyleValue => px(piece(i));
/** 그림은 무대 기준에 고정하고 조각은 창처럼 움직임: 어느 순간에 맞닿아도 그림이 이어짐(frameOf). */
const frame = (i: 0 | 1): StyleValue => {
  const b = piece(i);
  return b ? px(frameOf(b, width.value, props.split ? Math.max(idleH.value, natural.value) : idleH.value)) : {};
};
</script>
<template>
  <div ref="stage" class="stage" :class="[axis, { merged: !split, ready, live }]" :style="stageStyle">
    <slot />
    <div class="veil a" aria-hidden="true" :style="veil(0)"><div class="frame" :style="frame(0)"><BIdleArt uid="veil-a" /></div></div>
    <div class="veil b" aria-hidden="true" :style="veil(1)"><div class="frame" :style="frame(1)"><BIdleArt uid="veil-b" /></div></div>
  </div>
</template>
<style scoped>
/* Apple식 스프링(bounce ≈ .1): 끝에서 한 번 살짝 넘쳤다 자리 잡음. */
.stage{
  --spring:linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1);
  --dur:680ms;
  grid-column:1 / -1;display:grid;grid-template-columns:subgrid;position:relative;isolation:isolate
}
.stage.live{transition:margin-bottom var(--dur) var(--spring)}
.stage:not(.live) .veil,.stage:not(.live)>:deep(*){transition:none}
/* 칸은 제자리에 그대로 두고 보이기만: 조각이 도착한 뒤 드러나고, 붙을 땐 먼저 사라짐. */
.stage>:deep(:nth-child(-n+2)){transition:opacity 280ms var(--ease-out) 380ms}
.merged>:deep(:nth-child(-n+2)){opacity:0;pointer-events:none;transition-delay:0s;transition-duration:140ms}
/* 나란히일 때 짧은 칸은 높이만 늘림: 폭을 못 박아 비율이 폭을 키우지 않게. 칸 순서는 쓰는 쪽이 정함(홈 = 상태 → 결과). */
.x>:deep(:nth-child(-n+2)){width:100%;min-height:100%;box-sizing:border-box}

.veil{position:absolute;z-index:1;overflow:hidden;border-radius:var(--r-tile);background:color-mix(in srgb,var(--tile) 92%,var(--tint) 3%);pointer-events:none;
  opacity:0;transition:left var(--dur) var(--spring),top var(--dur) var(--spring),width var(--dur) var(--spring),height var(--dur) var(--spring),border-radius var(--dur) var(--spring),opacity 260ms var(--ease-out) 520ms}
.merged .veil{opacity:1;transition-delay:0s;transition-duration:var(--dur),var(--dur),var(--dur),var(--dur),var(--dur),120ms}
/* 붙은 조각은 맞닿은 모서리가 각져 한 장으로 보임. */
.x.merged .veil.a{border-start-end-radius:0;border-end-end-radius:0}
.x.merged .veil.b{border-start-start-radius:0;border-end-start-radius:0}
.y.merged .veil.a{border-end-start-radius:0;border-end-end-radius:0}
.y.merged .veil.b{border-start-start-radius:0;border-start-end-radius:0}
.frame{position:absolute;transition:left var(--dur) var(--spring),top var(--dur) var(--spring),height var(--dur) var(--spring)}

@media (prefers-reduced-motion: reduce){.stage.live{transition:none}.veil{transition-property:opacity}}
</style>
