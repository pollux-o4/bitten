<script setup lang="ts">
import { onUnmounted, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import { useObserved } from '../measure/size';
import './glass.css';

defineProps<{ title: string; note?: string; closeLabel: string }>();
const emit = defineEmits<{ close: [] }>();
const root = ref<HTMLElement>();
const GAP = 12;
const style = document.documentElement.style;
useObserved(root, (_, e) => style.setProperty('--notice-h', `${(e?.borderBoxSize[0]?.blockSize ?? 0) + GAP}px`));
onUnmounted(() => style.removeProperty('--notice-h'));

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
.notice{position:fixed;z-index:6;top:calc(12px + env(safe-area-inset-top));left:calc(12px + var(--side-w));right:12px;max-width:720px;margin:0 auto;box-sizing:border-box;display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:'icon text act close' 'more more more more';align-items:center;column-gap:10px;padding:8px 4px 8px 12px;border-radius:var(--r-tile);touch-action:none}
/* 놓으면 제자리로(끄는 동안은 1:1). spring 상한(UI-006 래칫) 안에서 ease-out. */
.notice:not(.dragging){transition:transform var(--dur-base) var(--ease-out)}
.icon{grid-area:icon;display:flex}
.text{grid-area:text;min-width:0}
.act{grid-area:act}
.close{grid-area:close}
.more{grid-area:more;display:flex;justify-content:flex-start;gap:4px;margin:2px 0 -6px -6px}
.title{margin:0;font-size:var(--fs-body);font-weight:600;word-break:keep-all;overflow-wrap:anywhere}
.note{margin:2px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.4;word-break:keep-all;overflow-wrap:anywhere}
.more :deep(.pb){padding:0 8px;font-size:var(--fs-footnote);font-weight:500;color:var(--ink-muted)}
/* 알림 안의 주 버튼은 면 위라 빛 그림자 없이(시트와 같은 문법). */
.act :deep(.primary){box-shadow:none}
/* 좁은 폰: 버튼이 제목 칸을 눌러 글자가 세로로 쪼개지지 않게, 버튼은 아래 줄 오른쪽으로. */
@media (max-width:419px){
  .notice{grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:'icon text close' 'act act act' 'more more more';row-gap:6px}
  .act{justify-self:end;margin-right:8px}
}
@media (min-width:720px){
  .notice{grid-template-columns:auto minmax(0,1fr) auto auto auto;grid-template-areas:'icon text more act close'}
  .more{margin:0}
}
</style>
