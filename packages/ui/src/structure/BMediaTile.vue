<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';
import { shared } from '../motion/shared';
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
    /** 공유 요소 전환 id. 주면 이 타일이 그 id의 출발 자리가 된다(useSharedEnter). */
    shareId?: string;
    interactive?: boolean;
  }>(),
  { span: 2, rows: 1 },
);
defineEmits<{ select: [] }>();
const instance = getCurrentInstance();
const isInteractive = computed(() => Boolean(props.interactive || instance?.vnode.props?.onSelect));
const loaded = ref(false);
const box = ref<HTMLElement>();
watch([() => props.shareId, box], ([id, el], [prevId, prevEl]) => {
  if (prevId && prevEl) shared.delete(prevId, prevEl);
  if (id && el) shared.set(id, el);
});
onBeforeUnmount(() => {
  if (props.shareId && box.value) shared.delete(props.shareId, box.value);
});
watch(
  () => props.src,
  () => {
    loaded.value = false;
  },
);
</script>
<template>
  <BTile :span="span" :rows="rows" flush :interactive="isInteractive" @select="$emit('select')">
    <div ref="box" class="mt" :class="{ busy: loading }" :style="ratio ? { aspectRatio: String(ratio) } : { minHeight: height ? `${height}px` : '120px' }">
      <div v-if="!src || !loaded" class="mt__ph" :role="src ? undefined : 'img'" :aria-label="src ? undefined : alt" :class="{ loading: loading && !preview }" />
      <img v-if="preview && !loaded" class="mt__live" :src="preview" alt="" aria-hidden="true" :style="{ '--p': progress ?? 0 }" />
      <img v-if="src" :src="src" :alt="alt" loading="lazy" decoding="async" :class="{ in: loaded }" @load="loaded = true" />
      <span v-if="loading" class="mt__sheen" aria-hidden="true" />
      <slot />
    </div>
    <span v-if="loading" class="mt__ring" aria-hidden="true" />
  </BTile>
</template>
<style scoped>
.mt{position:relative;height:100%;background:var(--meter-track)}
.mt img{opacity:0;transform:scale(1.02);transition:opacity var(--dur-slow) ease-out,transform var(--dur-slow) var(--spring)}
.mt img.in{opacity:1;transform:none}
.mt img.mt__live{opacity:1;filter:blur(calc((1 - var(--p)) * 10px + 2px)) saturate(calc(.7 + var(--p) * .3));transform:scale(1.06);transition:filter var(--dur-slow) linear}
.mt img,.mt__ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mt__ph{background:radial-gradient(circle at 30% 30%,var(--tint),transparent 70%),conic-gradient(from 40deg,var(--media-bg),var(--tint),var(--media-bg))}
.mt__ph.loading{filter:blur(14px) saturate(.7);animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{50%{opacity:.7}}
/* 생성 중 = 번지는 빛(DESIGN.md §0 무드): 가장자리를 도는 강조색 빛 + 표면을 훑는 광택. */
@property --mt-a{syntax:'<angle>';inherits:false;initial-value:0deg}
.mt__ring{position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;
  background:conic-gradient(from var(--mt-a),transparent 0 55%,color-mix(in srgb,var(--tint) 85%,white) 75%,transparent 95%);
  -webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);
  filter:drop-shadow(0 0 8px color-mix(in srgb,var(--tint) 60%,transparent));animation:mt-spin var(--dur-loop) linear infinite}
.mt__sheen{position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 35%,color-mix(in srgb,white 28%,transparent) 50%,transparent 65%);background-size:250% 100%;mix-blend-mode:soft-light;animation:mt-sheen var(--dur-loop) var(--spring) infinite}
@keyframes mt-spin{to{--mt-a:360deg}}
@keyframes mt-sheen{from{background-position:120% 0}to{background-position:-120% 0}}
@media (prefers-reduced-motion:reduce){.mt__ph.loading,.mt__ring,.mt__sheen{animation:none}.mt__sheen{display:none}}
</style>
