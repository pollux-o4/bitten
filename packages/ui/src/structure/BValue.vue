<script setup lang="ts">
import { computed } from 'vue';
import { splitNumber, useTween } from '../motion/tween';
import type { StatTone } from './stat';

/** Structure 부품: 값 + 단위. 숫자면 바뀔 때 부드럽게 잇는다(UI-004). 크기는 부모가 font-size로 정한다. */
const props = defineProps<{ value: string | number; unit?: string | undefined; tone?: StatTone | undefined }>();
const num = computed(() => splitNumber(props.value));
const tweened = useTween(() => num.value?.n ?? 0);
const shown = computed(() =>
  num.value ? `${tweened.value.toFixed(num.value.decimals)}${num.value.rest}` : props.value,
);
</script>
<template>
  <b class="b-value" :class="tone">{{ shown }}<small v-if="unit">{{ unit }}</small></b>
</template>
<style scoped>
.b-value{font-weight:700;letter-spacing:var(--track-tight);font-variant-numeric:tabular-nums;white-space:nowrap;transition:color var(--dur-base) ease}
.b-value small{font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted);margin-left:2px}
.b-value.active{color:var(--tint-ink)}.b-value.success{color:var(--success)}.b-value.warning{color:var(--warning)}.b-value.danger{color:var(--danger)}
</style>
