<script setup lang="ts">
import { computed } from 'vue';
import { splitNumber, useTween } from '../motion/tween';
import BTile from './BTile.vue';

/** Structure: 수치 하나를 보여 주는 타일. progress(0~1)가 있으면 막대를 그린다. 값이 바뀌면 부드럽게 잇는다(UI-004). */
const props = defineProps<{
  label: string;
  value: string | number;
  unit?: string;
  progress?: number;
  tone?: 'default' | 'success' | 'danger';
  span?: 1 | 2 | 3 | 4;
}>();
const num = computed(() => splitNumber(props.value));
const tweened = useTween(() => num.value?.n ?? 0);
const shown = computed(() =>
  num.value ? `${tweened.value.toFixed(num.value.decimals)}${num.value.rest}` : props.value,
);
</script>
<template>
  <BTile :label="label" :span="span ?? 2">
    <b class="m-val" :class="tone">{{ shown }}<small v-if="unit">{{ unit }}</small></b>
    <div v-if="progress != null" class="m-bar" :class="tone" role="progressbar" :aria-label="label" :aria-valuenow="Math.round(progress * 100)" aria-valuemin="0" aria-valuemax="100"><i :style="{ transform: `translateX(${(progress - 1) * 100}%)` }" /></div>
  </BTile>
</template>
<style scoped>
.m-val{display:block;font-size:var(--fs-metric);font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums;transition:color var(--dur-base) ease}
.m-val small{font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);margin-left:2px}
.m-val.success{color:var(--success)}.m-val.danger{color:var(--danger)}
.m-bar{height:6px;border-radius:3px;margin-top:8px;background:var(--meter-track);overflow:hidden}
.m-bar i{display:block;height:100%;background:var(--success);border-radius:3px;transition:transform var(--dur-slow) var(--spring),background-color var(--dur-base) ease;will-change:transform}
.m-bar.danger i{background:var(--danger)}
</style>
