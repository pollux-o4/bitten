<script setup lang="ts">
import { computed, ref, type StyleValue } from 'vue';
import BIdleArt from './BIdleArt.vue';
import { IDLE_RATIO, stageGeometry } from './split-geometry';
import { useStageMeasure } from './use-stage-measure';
import { useStageTransition } from './use-stage-transition';

/**
 * Structure:
 * 대기 ↔ 실행 무대(JOB-002). 대기는 비율과 무관한 고정 사각형 하나(전체 폭 4:3)에 그림 한 장.
 * 실행하면 그 사각형이 두 조각으로 나뉘어 두 칸 자리로 스프링 이동한 뒤 칸 내용이 드러나고, 끝나면 사각형으로 돌아옴.
 * 모든 비율 전환이 이 사각형을 거쳐서 칸 배치가 바뀌어도 모양이 튀지 않음. axis x = 나란히(각 span 2), y = 위아래(각 span 4).
 */
const props = withDefaults(defineProps<{ split: boolean; axis?: 'x' | 'y' }>(), { axis: 'x' });
/** 붙기·갈라지기·모양 교체가 화면에서 다 끝났음(단계 진행 신호, useStageSequence). */
const emit = defineEmits<{ settled: [] }>();

const stage = ref<HTMLElement>();
const veils = ref<HTMLElement[]>([]);

const { width, tiles, live } = useStageMeasure(stage);
const ready = computed(() => !!tiles.value && width.value > 0);
const geometry = computed(() =>
  tiles.value && width.value > 0 ? stageGeometry(width.value, tiles.value, props.split, 'var(--r-tile)') : undefined,
);
const idleH = computed(() => geometry.value?.idleH ?? width.value * IDLE_RATIO);
const natural = computed(() => geometry.value?.naturalH ?? 0);

const { toggling, swapping } = useStageTransition({
  stage,
  veils,
  split: () => props.split,
  axis: () => props.axis,
  natural,
  onSettled: () => emit('settled'),
});

const stageStyle = computed((): StyleValue => {
  if (!geometry.value) return {};
  // 높이를 직접 정하면 칸의 격자 크기 계산이 흔들려서, 제 높이는 두고 아래 여백으로만 대기 사각형 높이를 맞춤.
  return { marginBottom: `${geometry.value.marginBottom}px` };
});

const veil = (i: 0 | 1): StyleValue => {
  const g = geometry.value;
  if (!g) return {};
  return { width: `${width.value}px`, height: `${g.layerH}px`, clipPath: g.clips[i] };
};
</script>
<template>
  <div ref="stage" class="stage" :class="[axis, { merged: !split, ready, live: live && !swapping, toggling }]" :style="stageStyle">
    <slot />
    <div v-for="i in [0, 1] as const" :key="i" ref="veils" class="veil" aria-hidden="true" :style="veil(i)"><BIdleArt :uid="`veil-${i}`" :w="width" :h="idleH" /></div>
  </div>
</template>
<style scoped>
/* 무대 시간은 --dur-stage 하나에서 나옴: 조각은 그 시간 동안 미끄러지고(--ease-in-out: 재배치, UI-006 규칙 2), 칸 내용은 그 절반쯤에서 드러남. */
.stage{grid-column:1 / -1;display:grid;grid-template-columns:subgrid;row-gap:inherit;position:relative;isolation:isolate}
.stage.live.toggling{transition:margin-bottom var(--dur-stage) var(--ease-in-out)}
.stage:not(.live) .veil,.stage:not(.live)>:deep(*){transition:none}
/* 칸은 제자리에 그대로 두고 보이기만: 조각이 거의 도착하면 드러나고(살짝 작았다 제 크기로), 붙을 땐 먼저 사라짐. */
.stage>:deep(:nth-child(-n+2)){transition:opacity var(--dur-base) var(--ease-out) calc(var(--dur-stage) / 2),transform var(--dur-slow) var(--ease-out) calc(var(--dur-stage) / 2)}
.merged>:deep(:nth-child(-n+2)){opacity:0;transform:scale(.97);pointer-events:none;transition-delay:0s;transition-duration:var(--dur-fast)}
/* 나란히일 때 짧은 칸은 높이만 늘림: 폭을 못 박아 비율이 폭을 키우지 않게. 칸 순서는 쓰는 쪽이 정함(홈 = 상태 → 결과). */
.x>:deep(:nth-child(-n+2)){width:100%;min-height:100%;box-sizing:border-box}

/* 그림 조각: 창 모양은 무대 시간 내내, 갈라진 뒤 칸 내용과 교차하며 흐려짐. */
.veil{position:absolute;z-index:1;left:0;top:0;pointer-events:none;
  opacity:0;transition:clip-path var(--dur-stage) var(--ease-in-out),opacity var(--dur-base) var(--ease-out) calc(var(--dur-stage) * 2 / 3)}
.merged .veil{opacity:1;transition-delay:0s;transition-duration:var(--dur-stage),var(--dur-fast)}

</style>
