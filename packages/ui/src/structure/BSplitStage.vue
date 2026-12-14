<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, type StyleValue, watch } from 'vue';
import BIdleArt from './BIdleArt.vue';
import { type Box, cornersOf, idlePieces, naturalHeight, windowOf } from './split-geometry';

/**
 * Structure:
 * 대기 ↔ 실행 무대(JOB-002). 대기는 비율과 무관한 고정 사각형 하나(전체 폭 4:3)에 그림 한 장.
 * 실행하면 그 사각형이 두 조각으로 나뉘어 두 칸 자리로 스프링 이동한 뒤 칸 내용이 드러나고, 끝나면 사각형으로 돌아옴.
 * 모든 비율 전환이 이 사각형을 거쳐서 칸 배치가 바뀌어도 모양이 튀지 않음. axis x = 나란히(각 span 2), y = 위아래(각 span 4).
 */
const props = withDefaults(defineProps<{ split: boolean; axis?: 'x' | 'y' }>(), { axis: 'x' });
/** 붙기·갈라지기·모양 교체가 화면에서 다 끝났음(단계 진행 신호, useStageSequence). */
const emit = defineEmits<{ settled: [] }>();
const IDLE_RATIO = 3 / 4;

const stage = ref<HTMLElement>();
const veils = ref<HTMLElement[]>([]);
/**
 * 바뀐 상태가 그려진 뒤 조각들의 전환(창 모양·투명도)이 실제로 끝나면 알림. 시간을 추측하지 않는다.
 * 도중에 또 바뀌면 앞 기다림은 버린다(차례 번호). 전환이 없으면 다음 프레임에 바로 알림.
 */
let turn = 0;
const frame = () => new Promise((r) => requestAnimationFrame(r));
const announce = async () => {
  const mine = ++turn;
  await frame();
  await frame();
  await Promise.allSettled(veils.value.flatMap((v) => v.getAnimations()).map((a) => a.finished));
  if (mine === turn) emit('settled');
};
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
  const next: [Box, Box] = [box(a), box(b)];
  const same = (p: Box, q: Box) => p.left === q.left && p.top === q.top && p.width === q.width && p.height === q.height;
  if (width.value !== el.clientWidth) width.value = el.clientWidth;
  if (!(tiles.value && same(tiles.value[0], next[0]) && same(tiles.value[1], next[1]))) tiles.value = next;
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
// 칸 배치가 바뀐 그 프레임 안에 다시 잼(그리기 전 마이크로태스크): 옛 칸 높이로 외곽을 한 프레임 잘못 그리지 않게. 값이 같으면 멈춤.
onUpdated(measure);
/**
 * 붙은 채 축이 바뀌면 두 조각의 합은 같은 대기 사각형이라 보이는 변화가 없음: 그 한 프레임은 전환 없이 바로 바꿈.
 * 전환을 두면 칸 높이는 즉시, 아래 여백 보정은 스프링으로 따라가 무대 외곽이 꺼졌다 튀고(아래 내용 출렁임) 이음선이 미끄러짐.
 */
const swapping = ref(false);
/** 외곽 높이 보정(아래 여백)은 갈라짐·붙음이 바뀌는 동안만 움직임: 붙은 채 모양이 바뀌면 외곽은 대기 사각형 그대로. */
const toggling = ref(false);
let toggleTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => props.split,
  () => {
    toggling.value = true;
    clearTimeout(toggleTimer);
    toggleTimer = setTimeout(() => (toggling.value = false), 700);
  },
  { flush: 'sync' },
);
onBeforeUnmount(() => clearTimeout(toggleTimer));

watch(() => [props.split, props.axis], announce);
watch(
  () => props.axis,
  () => {
    if (props.split) return;
    swapping.value = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (swapping.value = false)));
  },
  { flush: 'sync' },
);

const idleH = computed(() => width.value * IDLE_RATIO);
const idleBoxes = computed(() => idlePieces(props.axis, width.value, idleH.value, tiles.value));
const ready = computed(() => !!tiles.value && width.value > 0);
const natural = computed(() => (tiles.value ? naturalHeight(tiles.value) : 0));
// 붙은 채 칸 높이가 바뀌면(모양 교체) 그 순간 붙기 전환은 끝난 것: 외곽을 대기 사각형에 바로 고정.
watch(
  natural,
  () => {
    if (props.split) return;
    clearTimeout(toggleTimer);
    toggling.value = false;
  },
  { flush: 'sync' },
);
const stageStyle = computed((): StyleValue => {
  if (!ready.value) return {};
  // 높이를 직접 정하면 칸의 격자 크기 계산이 흔들려서, 제 높이는 두고 아래 여백으로만 대기 사각형 높이를 맞춤.
  return { marginBottom: `${props.split ? 0 : idleH.value - natural.value}px` };
});
const piece = (i: 0 | 1) => (props.split ? tiles.value?.[i] : idleBoxes.value[i]);
/** 그림 층 높이: 두 칸을 다 덮는 높이. 그림 자체는 대기 사각형 크기로 위에 고정. */
const layerH = computed(() => Math.max(idleH.value, natural.value));
const layer = computed(
  (): StyleValue => ({
    width: `${width.value}px`,
    height: `${layerH.value}px`,
  }),
);
/** 조각 = 고정된 그림 위의 창: 창 모양(clip-path)만 전환해 그림을 다시 그리지 않는다(windowOf). */
const veil = (i: 0 | 1): StyleValue => {
  const b = piece(i);
  return b
    ? [
        layer.value,
        { clipPath: windowOf(b, width.value, layerH.value, cornersOf(props.axis, i, !props.split), 'var(--r-tile)') },
      ]
    : {};
};
</script>
<template>
  <div ref="stage" class="stage" :class="[axis, { merged: !split, ready, live: live && !swapping, toggling }]" :style="stageStyle">
    <slot />
    <div v-for="i in [0, 1] as const" :key="i" ref="veils" class="veil" aria-hidden="true" :style="veil(i)"><BIdleArt :uid="`veil-${i}`" :w="width" :h="idleH" /></div>
  </div>
</template>
<style scoped>
/* 미끄러짐: 넘침 없는 감속(바운스 0 스프링 근사). 넘쳤다 돌아오는 흔들림·덜컹 없이 자리 잡음. */
.stage{
  --glide:cubic-bezier(.32,.72,0,1);
  --dur:680ms;
  grid-column:1 / -1;display:grid;grid-template-columns:subgrid;row-gap:inherit;position:relative;isolation:isolate
}
.stage.live.toggling{transition:margin-bottom var(--dur) var(--glide)}
.stage:not(.live) .veil,.stage:not(.live)>:deep(*){transition:none}
/* 칸은 제자리에 그대로 두고 보이기만: 조각이 도착한 뒤 드러나고, 붙을 땐 먼저 사라짐. */
/* 드러날 땐 살짝 작았다 제 크기로(스프링), 그림 조각은 그 아래에서 흐려지며 교차. */
.stage>:deep(:nth-child(-n+2)){transition:opacity 320ms var(--ease-out) 360ms,transform 560ms var(--ease-out) 360ms}
.merged>:deep(:nth-child(-n+2)){opacity:0;transform:scale(.97);pointer-events:none;transition-delay:0s;transition-duration:140ms}
/* 나란히일 때 짧은 칸은 높이만 늘림: 폭을 못 박아 비율이 폭을 키우지 않게. 칸 순서는 쓰는 쪽이 정함(홈 = 상태 → 결과). */
.x>:deep(:nth-child(-n+2)){width:100%;min-height:100%;box-sizing:border-box}

.veil{position:absolute;z-index:1;left:0;top:0;pointer-events:none;
  opacity:0;transition:clip-path var(--dur) var(--glide),opacity 360ms var(--ease-out) 460ms}
.merged .veil{opacity:1;transition-delay:0s;transition-duration:var(--dur),120ms}

@media (prefers-reduced-motion: reduce){.stage.live{transition:none}.merged>:deep(:nth-child(-n+2)){transform:none}.veil{transition-property:opacity}}
</style>
