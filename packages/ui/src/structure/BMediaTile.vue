<script setup lang="ts">
import { ref, watch } from 'vue';
import BTile from './BTile.vue';

/** Structure: 결과 이미지를 담는 타일. Surface(BHud·BGlassTag)는 이 타일 안에만 둘 수 있다. */
const props = withDefaults(
  defineProps<{
    src?: string;
    alt: string;
    span?: 1 | 2 | 3 | 4;
    rows?: 1 | 2;
    height?: number;
    ratio?: number;
    loading?: boolean;
    /** 생성 중 잠재 미리보기 URL. 진행(0~1)이 오를수록 흐림이 걷힌다. 결과(src)가 오면 그 위로 덮인다. */
    preview?: string;
    progress?: number;
  }>(),
  { span: 2, rows: 1 },
);
defineEmits<{ select: [] }>();
const loaded = ref(false);
watch(
  () => props.src,
  () => {
    loaded.value = false;
  },
);
</script>
<template>
  <BTile :span="span" :rows="rows" flush interactive @select="$emit('select')">
    <div class="mt" :style="ratio ? { aspectRatio: String(ratio) } : { minHeight: height ? `${height}px` : '120px' }">
      <div v-if="!src || !loaded" class="mt__ph" :role="src ? undefined : 'img'" :aria-label="src ? undefined : alt" :class="{ loading: loading && !preview }" />
      <img v-if="preview && !loaded" class="mt__live" :src="preview" alt="" aria-hidden="true" :style="{ '--p': progress ?? 0 }" />
      <img v-if="src" :src="src" :alt="alt" loading="lazy" decoding="async" :class="{ in: loaded }" @load="loaded = true" />
      <slot />
    </div>
  </BTile>
</template>
<style scoped>
.mt{position:relative;height:100%;background:var(--meter-track)}
.mt img{opacity:0;transform:scale(1.02);transition:opacity var(--dur-slow) ease-out,transform var(--dur-slow) var(--spring)}
.mt img.in{opacity:1;transform:none}
.mt img.mt__live{opacity:1;filter:blur(calc((1 - var(--p)) * 10px + 2px)) saturate(calc(.7 + var(--p) * .3));transform:scale(1.06);transition:filter var(--dur-slow) linear}
.mt img,.mt__ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mt__ph{background:radial-gradient(circle at 30% 30%,#f4a261,transparent 70%),conic-gradient(from 40deg,#3a86ff,#f4a261,#3a86ff)}
.mt__ph.loading{filter:blur(14px) saturate(.7);animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{50%{opacity:.7}}
@media (prefers-reduced-motion:reduce){.mt__ph.loading{animation:none}}
</style>
