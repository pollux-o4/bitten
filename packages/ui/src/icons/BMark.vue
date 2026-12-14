<script setup lang="ts">
import { markShape as m } from '../tokens/tokens';

/** 브랜드 마크(UI-010). 색은 글자색(currentColor)을 따른다: 기본은 강조색. 이름은 옆 글자나 부모가 말하므로 장식. */
withDefaults(defineProps<{ size?: number }>(), { size: 24 });
const id = `bite-${Math.random().toString(36).slice(2, 8)}`;
</script>
<template>
  <svg class="mark" :width="size" :height="size" :viewBox="`0 0 ${m.view} ${m.view}`" aria-hidden="true" focusable="false">
    <mask :id="id"><rect :width="m.view" :height="m.view" fill="#fff" /><circle :cx="m.bite.cx" :cy="m.bite.cy" :r="m.bite.r" /></mask>
    <circle :cx="m.body.cx" :cy="m.body.cy" :r="m.body.r" fill="currentColor" :mask="`url(#${id})`" />
    <rect :x="m.crumb.x" :y="m.crumb.y" :width="m.crumb.size" :height="m.crumb.size" :rx="m.crumb.rx" fill="currentColor" />
  </svg>
</template>
<style scoped>
.mark{flex:none;display:block;color:var(--tint)}
</style>
