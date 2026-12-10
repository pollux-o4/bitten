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
    <!-- 뒤 장: 화면에 들어올 때 받는다(lazy). 받기 전에는 바탕색 띠. -->
    <img v-for="(s, i) in srcs.slice(1, 3).reverse()" :key="s" class="stk__layer" :class="`l${srcs.slice(1, 3).length - i}`" :src="s" alt="" aria-hidden="true" loading="lazy" decoding="async" />
    <BMediaTile class="stk__front" :span="1" :ratio="1" :src="srcs[0]" :alt="alt" :share-id="shareId" :selection="selection" @select="$emit('select')">
      <BGlassTag class="stk__n" aria-hidden="true"><BIcon name="layers" :size="12" />{{ count }}</BGlassTag>
      <slot />
    </BMediaTile>
  </div>
</template>
<style scoped>
.stk{position:relative;width:100%;height:100%}
.stk__layer{position:absolute;top:-8px;height:40%;width:auto;object-fit:cover;border-radius:var(--r-photo);background:var(--meter-track);transition:transform var(--dur-base) var(--ease-out)}
.stk__layer.l2{left:14%;right:14%;width:72%;filter:brightness(.7) saturate(.8)}
.stk__layer.l1{top:-4px;left:7%;right:7%;width:86%;filter:brightness(.88) saturate(.9)}
.stk__front{position:absolute;inset:0;box-shadow:0 -1px 0 color-mix(in srgb,var(--canvas) 70%,transparent)}
/* 가리키면 뒤 장이 부채처럼 살짝 벌어진다. 틈(8px) 안에서만 움직여 위 줄을 덮지 않는다. */
@media (hover:hover){
  .stk:hover .stk__layer.l2{transform:rotate(-2deg)}
  .stk:hover .stk__layer.l1{transform:rotate(1.5deg)}
}
.stk__n{left:6px;bottom:6px;display:inline-flex;align-items:center;gap:3px;padding:2px 7px;font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.stk__layer{transition:none}}
</style>
