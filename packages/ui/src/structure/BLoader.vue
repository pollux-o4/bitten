<script setup lang="ts">
import { computed } from 'vue';
import { biteLoaderSvg } from './bite-loader';

/**
 * Structure: 모양을 미리 알 수 없는 기다림(UI-012). 브랜드 마크를 한 입씩 베어 먹는 그림.
 * 모양을 아는 기다림(목록·피드·격자)은 BSkeleton. 읽어 줄 문구 = label(보이는 글도 같음).
 * 크기는 뷰포트를 따른다(모바일 작게 · 태블릿·데스크톱 크게). size(px)를 주면 고정.
 * place: inline = 자리만큼 · fill = 화면 본문 한가운데 · screen = 앱 전체를 덮음.
 */
const props = withDefaults(
  defineProps<{ label: string; size?: number; place?: 'inline' | 'fill' | 'screen'; caption?: boolean }>(),
  {
    place: 'fill',
    caption: true,
  },
);
const svg = computed(() => biteLoaderSvg(`bl-${Math.random().toString(36).slice(2, 8)}`));
</script>
<template>
  <div class="b-loader" role="status" :aria-label="label" :data-fill="place === 'fill' ? '' : undefined" :data-screen="place === 'screen' ? '' : undefined"
    :style="size ? { '--bl-size': `${size}px` } : undefined">
    <!-- 고정 그림(사용자 글자 없음) -->
    <span aria-hidden="true" v-html="svg" />
    <span v-if="caption" class="bl-label" aria-hidden="true">{{ label }}</span>
  </div>
</template>
