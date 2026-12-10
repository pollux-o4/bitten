<script setup lang="ts">
import type { StatTone } from './stat';

/** Structure 부품: 0~1 진행 막대. 기본은 무채색, 성공·위험일 때만 색(DESIGN.md §5). 폭 대신 transform으로 그려 레이아웃을 다시 계산하지 않는다. */
defineProps<{
  progress?: number | undefined;
  indeterminate?: boolean | undefined;
  label: string;
  tone?: StatTone | undefined;
}>();
</script>
<template>
  <div
    class="b-meter"
    :class="[tone, { indeterminate }]"
    role="progressbar"
    :aria-label="label"
    :aria-valuenow="indeterminate ? undefined : Math.round((progress ?? 0) * 100)"
    aria-valuemin="0"
    aria-valuemax="100"
  >
    <i :style="indeterminate ? undefined : { transform: `translateX(${((progress ?? 0) - 1) * 100}%)` }" />
  </div>
</template>
<style scoped>
.b-meter{height:var(--meter-h,4px);border-radius:var(--r-pill);background:var(--meter-track);overflow:hidden}
.b-meter i{display:block;height:100%;border-radius:inherit;background:color-mix(in srgb,var(--ink) 72%,transparent);transition:transform var(--dur-slow) var(--ease-out),background-color var(--dur-base) ease;will-change:transform}
.b-meter.active i{background:var(--tint)}.b-meter.success i{background:var(--success)}.b-meter.warning i{background:var(--warning)}.b-meter.danger i{background:var(--danger)}
.b-meter.indeterminate i{width:40%;animation:b-meter-indeterminate var(--dur-loop) ease-in-out infinite}
@keyframes b-meter-indeterminate{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
@media (prefers-reduced-motion:reduce){.b-meter.indeterminate i{animation:none;width:100%}}
</style>
