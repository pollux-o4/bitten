<script setup lang="ts">
import { computed, getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { shared } from '../motion/shared';
import BProgressiveImage from './BProgressiveImage.vue';
import BTile from './BTile.vue';
import { learnTone, toneOf } from './tile-tone';

const props = withDefaults(
  defineProps<{
    src?: string | undefined;
    placeholder?: string;
    alt: string;
    span?: 1 | 2 | 3 | 4;
    rows?: 1 | 2;
    height?: number;
    ratio?: number;
    loading?: boolean;
    preview?: string;
    progress?: number;
    shareId?: string | undefined;
    interactive?: boolean;
    /** boolean은 Vue가 false로 바꿔 미지정과 구분 불가. */
    selection?: 'off' | 'on' | 'mixed' | undefined;
    bleed?: boolean;
    /** SHARE-006 */
    sensitive?: boolean | undefined;
    /** contain: 칸 비율 밖 사진(파노라마·세로 띠)을 자르지 않고 전부 보이고, 빈 자리는 같은 사진을 흐리게 깐다 */
    fit?: 'cover' | 'contain';
  }>(),
  { span: 2, rows: 1, fit: 'cover' },
);
defineEmits<{ select: [] }>();
const instance = getCurrentInstance();
const isInteractive = computed(() => Boolean(props.interactive || instance?.vnode.props?.onSelect));
const loaded = ref(false);
const failed = ref(false);
const box = ref<HTMLElement>();
const tone = computed(() => toneOf(props.src));
function onLoad() {
  loaded.value = true;
  const img = box.value?.querySelector<HTMLImageElement>('.pi__full');
  if (img && props.src) learnTone(props.src, img);
}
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
    failed.value = false;
  },
);
</script>
<template>
  <BTile :span="span" :rows="rows" flush :class="{ 'mt-bleed': bleed }" :interactive="isInteractive" :aria-pressed="selection === 'mixed' ? 'mixed' : selection === 'on' ? true : selection ? false : undefined" @select="$emit('select')">
    <div ref="box" class="mt" :class="{ busy: loading, veiled: sensitive }" :style="ratio ? { aspectRatio: String(ratio) } : { minHeight: height ? `${height}px` : '120px' }">
      <div v-if="!src || !loaded" class="mt__ph" :style="tone ? { background: tone } : undefined" :role="src ? undefined : 'img'" :aria-label="src ? undefined : alt" :class="{ mood: loading, loading: loading && !preview, wait: src && !loading && !failed }">
        <BIcon v-if="failed" name="alert" :size="22" />
      </div>
      <img v-if="preview && !loaded" class="mt__live" :src="preview" alt="" aria-hidden="true" :style="{ '--p': progress ?? 0 }" />
      <img v-if="src && fit === 'contain'" class="mt__back" :src="src" alt="" aria-hidden="true" />
      <BProgressiveImage v-if="src" class="mt__img" :class="{ in: loaded, whole: fit === 'contain' }" :src="src" :placeholder="placeholder" :alt="alt" :fit="fit" @load="onLoad" @error="failed = true" />
      <span v-if="sensitive" class="mt__veil" role="img" :aria-label="t('gallery.shared.sensitiveNote')"><BIcon name="eye" :size="18" /></span>
      <span v-if="loading" class="mt__sheen" aria-hidden="true" />
      <slot />
      <span v-if="selection" class="mt__pick" :class="{ on: selection !== 'off' }" aria-hidden="true"><BIcon v-if="selection !== 'off'" :name="selection === 'on' ? 'check' : 'minus'" :size="14" /></span>
    </div>
    <span v-if="loading" class="mt__ring" aria-hidden="true" />
  </BTile>
</template>
<style scoped>
.b-tile.mt-bleed{border:0;border-radius:0;box-shadow:none}
.mt{position:relative;width:100%;height:100%;background:var(--meter-track)}
.mt__img{transform:scale(1.03);transition:transform var(--dur-slow) var(--ease-out)}
.mt__img.in{transform:none}
.veiled .mt__img{filter:blur(24px);transform:scale(1.08)}
.mt__veil{position:absolute;inset:0;display:grid;place-items:center;background:color-mix(in srgb,var(--p-black) 35%,transparent);color:var(--on-tint);pointer-events:none}
.mt img.mt__live{opacity:1;filter:blur(calc((1 - var(--p)) * 10px + 2px)) saturate(calc(.7 + var(--p) * .3));transform:scale(1.06);transition:filter var(--dur-slow) linear}
.mt img,.mt__img,.mt__ph{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mt img.mt__back{filter:blur(18px) saturate(1.1);transform:scale(1.15);opacity:.7}
.mt__img.whole :deep(img){object-fit:contain}
.mt__ph{display:grid;place-items:center;background:var(--meter-track);color:var(--ink-muted)}
.mt__ph.mood{background:var(--idle-surface)}
.mt__pick{position:absolute;z-index:1;right:8px;bottom:8px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;box-sizing:border-box;border:2px solid var(--on-tint);background:color-mix(in srgb,var(--media-bg) 30%,transparent)}
.mt__pick.on{background:var(--tint);color:var(--on-tint)}
.mt:has(.mt__pick.on)::after{content:'';position:absolute;inset:0;background:color-mix(in srgb,var(--canvas) 35%,transparent);pointer-events:none}
/* 합성 전용(transform)으로 다수 타일 동시 애니메이션 부하 방지. */
.mt__ph.wait{overflow:hidden}
.mt__ph.wait::before{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 30%,color-mix(in srgb,var(--ink-muted) 14%,transparent) 50%,transparent 70%);animation:mt-sweep var(--dur-loop) linear infinite}
.mt__ph.loading{filter:blur(14px) saturate(.7);animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{50%{opacity:.7}}
@property --mt-a{syntax:'<angle>';inherits:false;initial-value:0deg}
.mt__ring{position:absolute;inset:0;border-radius:inherit;padding:2px;pointer-events:none;
  background:conic-gradient(from var(--mt-a),transparent 0 55%,color-mix(in srgb,var(--tint) 85%,white) 75%,transparent 95%);
  -webkit-mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0);
  filter:drop-shadow(0 0 8px color-mix(in srgb,var(--tint) 60%,transparent));animation:mt-spin var(--dur-loop) linear infinite}
.mt__sheen{position:absolute;inset:0;pointer-events:none;overflow:hidden;mix-blend-mode:soft-light}
.mt__sheen::before{content:'';position:absolute;inset:0;background:linear-gradient(110deg,transparent 35%,color-mix(in srgb,white 28%,transparent) 50%,transparent 65%);animation:mt-sweep var(--dur-loop) linear infinite}
@keyframes mt-spin{to{--mt-a:360deg}}
@keyframes mt-sweep{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
</style>
