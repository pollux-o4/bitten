<script setup lang="ts">
import { computed, ref, type StyleValue } from 'vue';
import BIdleArt from './BIdleArt.vue';
import { IDLE_RATIO, stageGeometry } from './split-geometry';
import { useStageMeasure } from './use-stage-measure';
import { useStageTransition } from './use-stage-transition';

const props = withDefaults(defineProps<{ split: boolean; axis?: 'x' | 'y'; fill?: number }>(), { axis: 'x', fill: 0 });
const emit = defineEmits<{ settled: [] }>();

const stage = ref<HTMLElement>();
const veils = ref<HTMLElement[]>([]);

const { width, tiles, live } = useStageMeasure(stage);
const ready = computed(() => !!tiles.value && width.value > 0);
const geometry = computed(() =>
  tiles.value && width.value > 0
    ? stageGeometry(width.value, tiles.value, props.split, 'var(--r-tile)', props.fill)
    : undefined,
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
  if (!geometry.value) return props.split && props.fill ? { minHeight: `${props.fill}px` } : {};
  // 높이를 직접 주면 격자 크기 계산이 흔들려 marginBottom으로 대기 높이 맞춤
  return {
    marginBottom: `${geometry.value.marginBottom}px`,
    ...(props.split && props.fill ? { minHeight: `${props.fill}px` } : {}),
  };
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
.stage{grid-column:1 / -1;display:grid;grid-template-columns:subgrid;row-gap:inherit;position:relative;isolation:isolate}
.stage.live.toggling{transition:margin-bottom var(--dur-stage) var(--ease-in-out)}
.stage:not(.live) .veil,.stage:not(.live)>:deep(*){transition:none}
.stage>:deep(:nth-child(-n+2)){transition:opacity var(--dur-base) var(--ease-out) calc(var(--dur-stage) / 2),transform var(--dur-slow) var(--ease-out) calc(var(--dur-stage) / 2)}
.merged>:deep(:nth-child(-n+2)){opacity:0;transform:scale(.97);pointer-events:none;transition-delay:0s;transition-duration:var(--dur-fast)}
.x>:deep(:nth-child(-n+2)){width:100%;min-height:100%;box-sizing:border-box}

.veil{position:absolute;z-index:1;left:0;top:0;pointer-events:none;
  opacity:0;transition:clip-path var(--dur-stage) var(--ease-in-out),opacity var(--dur-base) var(--ease-out) calc(var(--dur-stage) * 2 / 3)}
.merged .veil{opacity:1;transition-delay:0s;transition-duration:var(--dur-stage),var(--dur-fast)}

</style>
