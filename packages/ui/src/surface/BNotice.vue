<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import './glass.css';

/**
 * Surface: 화면 위 알림. 뒤 화면을 잠그지 않고, 떠 있는 동안 화면 내용을 제 키만큼 내려(--notice-h) 아무것도 가리지 않는다.
 * 그림은 #icon, 할 일은 기본 슬롯, 덜 중요한 선택은 #more(좁은 화면은 아랫줄, 넓은 화면은 같은 줄). 손가락으로 위로 밀어 닫는다.
 */
defineProps<{ title: string; note?: string; closeLabel: string }>();
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement>();
const GAP = 12;
const style = document.documentElement.style;
let size: ResizeObserver | undefined;
onMounted(() => {
  size = new ResizeObserver(([e]) =>
    style.setProperty('--notice-h', `${(e?.borderBoxSize[0]?.blockSize ?? 0) + GAP}px`),
  );
  if (root.value) size.observe(root.value);
});
onUnmounted(() => {
  size?.disconnect();
  style.removeProperty('--notice-h');
});

/** 위로 밀기: 손가락을 1:1로 따라가고, 충분히 밀었거나 빠르게 튕기면 닫는다. 아래로는 저항을 둔다. */
const dy = ref(0);
let start: { y: number; t: number } | undefined;
const down = (e: PointerEvent) => {
  if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return;
  start = { y: e.clientY, t: e.timeStamp };
  root.value?.setPointerCapture(e.pointerId);
};
const move = (e: PointerEvent) => {
  if (!start) return;
  const d = e.clientY - start.y;
  dy.value = d < 0 ? d : d / 6;
};
const up = (e: PointerEvent) => {
  if (!start) return;
  const speed = dy.value / Math.max(1, e.timeStamp - start.t);
  start = undefined;
  if (dy.value < -40 || speed < -0.5) emit('close');
  else dy.value = 0;
};
</script>
<template>
  <section ref="root" class="notice glass thick" :class="{ dragging: dy !== 0 }" :style="dy ? { transform: `translateY(${dy}px)` } : undefined" role="region" :aria-label="title" @keydown.esc="emit('close')"
    @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
    <div v-if="$slots.icon" class="icon" aria-hidden="true"><slot name="icon" /></div>
    <div class="text">
      <p class="title">{{ title }}</p>
      <p v-if="note" class="note">{{ note }}</p>
    </div>
    <div v-if="$slots.more" class="more"><slot name="more" /></div>
    <div v-if="$slots.default" class="act"><slot /></div>
    <BPressButton variant="plain" shape="round" class="close" :label="closeLabel" @click="emit('close')"><BIcon name="close" :size="18" /></BPressButton>
  </section>
</template>
<style scoped>
.notice{position:fixed;z-index:6;top:calc(12px + env(safe-area-inset-top));left:12px;right:12px;max-width:720px;margin:0 auto;box-sizing:border-box;display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:'icon text act close' 'more more more more';align-items:center;column-gap:10px;padding:8px 4px 8px 12px;border-radius:var(--r-tile);touch-action:none}
/* 놓으면 제자리로(끄는 동안은 1:1). spring 상한(UI-006 래칫) 안에서 ease-out. */
.notice:not(.dragging){transition:transform var(--dur-base) var(--ease-out)}
.icon{grid-area:icon;display:flex}
.text{grid-area:text;min-width:0}
.act{grid-area:act}
.close{grid-area:close}
.more{grid-area:more;display:flex;justify-content:flex-start;gap:4px;margin:2px 0 -6px -6px}
.title{margin:0;font-size:var(--fs-body);font-weight:600}
.note{margin:2px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.4;word-break:keep-all;overflow-wrap:anywhere}
.more :deep(.pb){padding:0 8px;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted)}
/* 알림 안의 주 버튼은 면 위라 빛 그림자 없이(시트와 같은 문법). */
.act :deep(.primary){box-shadow:none}
@media (min-width:720px){
  .notice{grid-template-columns:auto minmax(0,1fr) auto auto auto;grid-template-areas:'icon text more act close'}
  .more{margin:0}
}
</style>
