<script setup lang="ts">
import { computed, useId } from 'vue';
import { brandName } from '../tokens/tokens';
import { markSvg } from './mark-svg';

/**
 * 브랜드 마크(UI-010). 색은 글자색(currentColor)을 따른다: 기본은 강조색. 그림 = markSvg 하나.
 * wordmark를 주면 앱 이름을 붙인다: row = 사이드바 머리처럼 옆에, stack = 들어가기 화면처럼 아래에.
 */
const props = withDefaults(defineProps<{ size?: number; wordmark?: 'row' | 'stack' }>(), { size: 24 });
const id = useId();
const svg = computed(() =>
  markSvg({
    id,
    attrs: `class="mark" width="${props.size}" height="${props.size}" aria-hidden="true" focusable="false"`,
  }),
);
</script>
<template>
  <span class="brand" :class="wordmark ?? 'solo'">
    <!-- 고정 그림(사용자 글자 없음) -->
    <span class="art" v-html="svg" />
    <span v-if="wordmark" class="name">{{ brandName }}</span>
  </span>
</template>
<style scoped>
.art{display:contents}
.art :deep(.mark){flex:none;display:block;color:var(--tint)}
.brand{min-width:0;color:var(--ink)}
.solo{display:contents}
.row{display:flex;align-items:center;gap:9px}
.row .name{font:700 var(--fs-title) var(--font-sans);letter-spacing:var(--track-tight)}
.stack{display:grid;justify-items:center;gap:10px}
.stack .name{font:800 var(--fs-headline) var(--font-sans);letter-spacing:var(--track-display)}
</style>
