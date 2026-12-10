<script setup lang="ts">
import { ICONS, type IconName } from './paths';

/** 기초 요소: 선 아이콘. 색은 currentColor, 크기는 size(px). 장식용이라 스크린리더에서 숨긴다(이름은 버튼이 갖는다). */
withDefaults(defineProps<{ name: IconName; size?: number; filled?: boolean }>(), { size: 22 });
</script>
<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="b-icon">
    <path pathLength="1" :d="ICONS[name]" :fill="filled ? 'currentColor' : 'none'" />
  </svg>
</template>
<style scoped>
.b-icon{flex:none;display:block}
</style>
