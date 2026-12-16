<script setup lang="ts">
import { computed } from 'vue';
import { splitNumber, useTween } from '../motion/tween';
import type { StatTone } from './stat';

/** Structure 부품: 값 + 단위. 숫자면 바뀔 때 부드럽게 잇는다(UI-004). 크기는 부모가 font-size로 정한다. */
const props = defineProps<{
  value: string | number;
  unit?: string | undefined;
  tone?: StatTone | undefined;
  /** 처음 보일 때 0에서 차오른다(UI-004). */
  enter?: boolean | undefined;
}>();
const num = computed(() => splitNumber(props.value));
const tweened = useTween(() => num.value?.n ?? 0, { enter: props.enter });
const shown = computed(() =>
  num.value ? `${tweened.value.toFixed(num.value.decimals)}${num.value.rest}` : props.value,
);
</script>
<template>
  <b class="b-value" :class="tone">{{ shown }}<small v-if="unit">{{ unit }}</small></b>
</template>
<style scoped>
/* 수와 단위는 각자 한 덩어리: 좁으면 단위가 통째로 다음 줄로 내려간다(수·단위 안에서는 끊지 않음). */
.b-value{font-weight:700;letter-spacing:var(--track-tight);font-variant-numeric:tabular-nums;transition:color var(--dur-base) ease}
.b-value small{display:inline-block;white-space:nowrap;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);margin-left:2px}
.b-value.active{color:var(--tint-ink)}.b-value.success{color:var(--success)}.b-value.warning{color:var(--warning)}.b-value.danger{color:var(--danger)}
</style>
