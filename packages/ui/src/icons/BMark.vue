<script setup lang="ts">
import { brandName, markShape as m } from '../tokens/tokens';

/**
 * 브랜드 마크(UI-010). 색은 글자색(currentColor)을 따른다: 기본은 강조색.
 * wordmark를 주면 앱 이름을 붙인다: row = 사이드바 머리처럼 옆에, stack = 들어가기 화면처럼 아래에.
 */
withDefaults(defineProps<{ size?: number; wordmark?: 'row' | 'stack' }>(), { size: 24 });
const id = `bite-${Math.random().toString(36).slice(2, 8)}`;
</script>
<template>
  <span class="brand" :class="wordmark ?? 'solo'">
    <svg class="mark" :width="size" :height="size" :viewBox="`0 0 ${m.view} ${m.view}`" aria-hidden="true" focusable="false">
      <mask :id="id"><rect :width="m.view" :height="m.view" fill="#fff" /><circle :cx="m.bite.cx" :cy="m.bite.cy" :r="m.bite.r" /></mask>
      <circle :cx="m.body.cx" :cy="m.body.cy" :r="m.body.r" fill="currentColor" :mask="`url(#${id})`" />
      <rect :x="m.crumb.x" :y="m.crumb.y" :width="m.crumb.size" :height="m.crumb.size" :rx="m.crumb.rx" fill="currentColor" />
    </svg>
    <span v-if="wordmark" class="name">{{ brandName }}</span>
  </span>
</template>
<style scoped>
.mark{flex:none;display:block;color:var(--tint)}
.brand{min-width:0;color:var(--ink)}
.solo{display:contents}
.row{display:flex;align-items:center;gap:9px}
.row .name{font:700 var(--fs-title) var(--font-sans);letter-spacing:var(--track-tight)}
.stack{display:grid;justify-items:center;gap:10px}
.stack .name{font:800 var(--fs-headline) var(--font-sans);letter-spacing:var(--track-display)}
</style>
