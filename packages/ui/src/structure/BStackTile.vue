<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';
import BGlassTag from '../surface/BGlassTag.vue';
import BMediaTile from './BMediaTile.vue';

/**
 * Structure: 여러 장을 한 칸에 접은 더미(사진 앱 연사 묶음). 앞 장은 낱장 칸과 같은 크기·윗선이고,
 * 뒤 두 장이 위쪽 줄 사이 틈으로 좁아지며 비친다. 장 수는 왼쪽 아래 배지. BPhotoGroup 칸 안에서 쓴다.
 */
defineProps<{
  /** 앞 장, 뒤 장들 순서. 앞 장 하나만 크게, 뒤 둘은 띠로. */
  srcs: readonly string[];
  count: number;
  alt: string;
  shareId?: string | undefined;
  selection?: 'off' | 'on' | 'mixed' | undefined;
}>();
defineEmits<{ select: [] }>();
</script>
<template>
  <div class="stk">
    <span v-for="n in Math.min(srcs.length - 1, 2)" :key="n" class="stk__layer" :class="`l${n}`" aria-hidden="true" />
    <BMediaTile class="stk__front" :span="1" :ratio="1" :src="srcs[0]" :alt="alt" :share-id="shareId" :selection="selection" @select="$emit('select')">
      <BGlassTag class="stk__n" aria-hidden="true"><BIcon name="layers" :size="12" />{{ count }}</BGlassTag>
      <slot />
    </BMediaTile>
  </div>
</template>
<style scoped>
.stk{position:relative;width:100%;height:100%;isolation:isolate}
.stk__layer{position:absolute;inset:0;z-index:-1;border-radius:var(--r-photo);transform-origin:50% 0;transition:transform var(--dur-slow) var(--ease-out);animation:stk-deal var(--dur-slow) var(--ease-out) backwards;animation-delay:calc(var(--stagger) * 6)}
.stk__layer.l1{transform:translateY(-4px) scaleX(.92);background:color-mix(in srgb,var(--ink) 34%,var(--canvas))}
.stk__layer.l2{transform:translateY(-8px) scaleX(.82);background:color-mix(in srgb,var(--ink) 16%,var(--canvas))}
.stk__front{position:absolute;inset:0;border-radius:var(--r-photo);transition:transform var(--dur-slow) var(--ease-out)}
.stk:active .stk__layer.l1{transform:translateY(-6px) scaleX(.94)}
.stk:active .stk__layer.l2{transform:translateY(-10px) scaleX(.86)}
@media (hover:hover) and (pointer:fine){
  .stk:hover .stk__layer.l1{transform:translateY(-6px) scaleX(.94)}
  .stk:hover .stk__layer.l2{transform:translateY(-10px) scaleX(.86)}
}
.stk__n{left:6px;bottom:6px;display:inline-flex;align-items:center;gap:3px;padding:2px 7px 2px 6px;font-size:var(--fs-caption);font-weight:700;font-variant-numeric:tabular-nums}
@keyframes stk-deal{from{transform:none}}
@media (prefers-reduced-motion:reduce){.stk__layer,.stk__front{transition:none;animation:none}}
</style>
