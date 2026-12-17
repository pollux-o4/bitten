<script setup lang="ts">
import { ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';
import './glass.css';

/**
 * Surface: 화면 아래에 떠서 한 가지를 묻는 카드(권한 전 질문 등). 뒤 화면을 막지 않는다.
 * 아래로 밀거나 빠르게 튕기면 「나중에」와 같다. 위로는 저항만 준다.
 */
defineProps<{ icon: IconName; title: string; note?: string; yes: string; later: string; busy?: boolean }>();
const emit = defineEmits<{ yes: []; later: [] }>();

const dy = ref(0);
let start: { y: number; t: number } | undefined;
const down = (e: PointerEvent) => {
  if (start || (e.target as Element).closest('button')) return; // 두 번째 손가락은 무시
  start = { y: e.clientY, t: e.timeStamp };
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
};
const move = (e: PointerEvent) => {
  if (!start) return;
  const d = e.clientY - start.y;
  dy.value = d > 0 ? d : d / 6;
};
const up = (e: PointerEvent) => {
  if (!start) return;
  const speed = dy.value / Math.max(1, e.timeStamp - start.t);
  start = undefined;
  if (dy.value > 48 || speed > 0.11) emit('later');
  else dy.value = 0;
};
</script>
<template>
  <section class="prompt glass thick" :class="{ dragging: dy !== 0 }" :style="dy ? { transform: `translateY(${dy}px)` } : undefined" role="dialog" aria-modal="false" :aria-label="title"
    @keydown.esc="emit('later')" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
    <span class="glyph" aria-hidden="true"><BIcon :name="icon" :size="22" /></span>
    <div class="text">
      <p class="title">{{ title }}</p>
      <p v-if="note" class="note">{{ note }}</p>
    </div>
    <div class="acts">
      <BPressButton variant="plain" :disabled="busy" @click="emit('later')">{{ later }}</BPressButton>
      <BPressButton variant="primary" :loading="busy" @click="emit('yes')">{{ yes }}</BPressButton>
    </div>
  </section>
</template>
<style scoped>
.prompt{position:fixed;z-index:21;left:calc(12px + var(--side-w, 0px));right:12px;bottom:calc(12px + var(--dock, 0px) + env(safe-area-inset-bottom));max-width:440px;margin:0 auto;box-sizing:border-box;display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:'glyph text' 'acts acts';column-gap:12px;row-gap:12px;padding:16px;border-radius:var(--r-tile);touch-action:none}
.prompt:not(.dragging){transition:transform var(--dur-base) var(--ease-out)}
.glyph{grid-area:glyph;display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:color-mix(in srgb,var(--tint) 16%,transparent);color:var(--tint-ink);transform-origin:50% 20%;animation:ring var(--dur-stage) var(--ease-out) var(--dur-base) 1 both}
.text{grid-area:text;min-width:0;align-self:center}
.title{margin:0;font-size:var(--fs-body);font-weight:600;word-break:keep-all;overflow-wrap:anywhere}
.note{margin:2px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.4;word-break:keep-all;overflow-wrap:anywhere}
.acts{grid-area:acts;display:grid;grid-template-columns:1fr 1fr;gap:8px}
/* 한 번만 가볍게 흔드는 종: 무엇을 묻는지 아이콘이 먼저 말한다(드문 표면이라 장식 허용). */
@keyframes ring{0%,100%{transform:rotate(0)}20%{transform:rotate(14deg)}40%{transform:rotate(-10deg)}60%{transform:rotate(6deg)}80%{transform:rotate(-3deg)}}
</style>
