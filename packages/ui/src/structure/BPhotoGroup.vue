<script setup lang="ts" generic="T extends { key: string }">
/**
 * Structure: BPhotoFlow 안의 날짜 묶음. cells = 이 묶음의 칸들(key로 구분), 칸 하나는 기본 슬롯으로 그린다. 칸이 줄 폭보다 적으면 그만큼만 넓어져 옆 묶음과 한 줄에 선다.
 * 이름 줄은 스크롤 중 위에 붙고(바탕을 깔아 사진 위에서도 읽힌다), 오른쪽 #actions 자리에 묶음 조작을 둔다.
 * 칸들은 TransitionGroup이라 칸이 늘고 줄 때 이웃이 미끄러져 자리를 낸다(FLIP).
 */
import { inject, ref, type VNode } from 'vue';
import { PHOTO_COLS } from './photo-flow';

defineProps<{ label: string; cells: readonly T[] }>();
defineSlots<{ actions?: () => VNode[]; default: (p: { cell: T }) => VNode[] }>();
const cols = inject(PHOTO_COLS, ref(3));
</script>
<template>
  <section class="pgrp" :style="{ '--n': cells.length, '--cols': cols }" :aria-label="label">
    <h2 class="pgrp__head"><span class="pgrp__label">{{ label }}</span><slot name="actions" /></h2>
    <TransitionGroup tag="div" name="pgrp" class="pgrp__cells"><div v-for="c in cells" :key="c.key" class="pgrp__cell"><slot :cell="c" /></div></TransitionGroup>
  </section>
</template>
<style scoped>
.pgrp{--n:1;--cols:3;--gap:var(--gap-photo);--cell:calc((100cqw - (var(--cols) - 1) * var(--gap)) / var(--cols));--k:min(var(--n), var(--cols));width:calc(var(--k) * var(--cell) + (var(--k) - 1) * var(--gap));min-width:0;animation:pgrp-in var(--dur-enter) var(--ease-out) backwards}
.pgrp:nth-child(2){animation-delay:var(--stagger)}.pgrp:nth-child(3){animation-delay:calc(var(--stagger) * 2)}
/* 이름 줄은 낮게(28px). #actions 조작은 터치 높이를 지키되 위아래로 넘치게(음수 여백) 두어 줄 높이를 바꾸지 않는다 — 칩이 나타나도 칸이 밀리지 않는다. */
.pgrp__head{position:sticky;top:env(safe-area-inset-top);z-index:2;display:flex;align-items:center;gap:10px;height:28px;margin:0 0 8px;padding:0;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted);background:linear-gradient(var(--canvas) 70%,transparent)}
.pgrp__label{flex-shrink:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 줄 사이 10px = 더미 뒤 장이 비치는 틈. 칸 사이는 사진 간격. */
.pgrp__cells{display:grid;grid-template-columns:repeat(var(--k),var(--cell));gap:10px var(--gap);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
/* 칸 = 정사각 1×1 격자: 안의 타일(낱장·더미)이 칸을 꽉 채운다. */
.pgrp__cell{position:relative;display:grid;aspect-ratio:1;min-width:0}
.pgrp-enter-active{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out)}
.pgrp-enter-from{opacity:0;transform:scale(.92)}
.pgrp-leave-active{display:none}
.pgrp-move{transition:transform var(--dur-base) var(--ease-in-out)}
@keyframes pgrp-in{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){.pgrp{animation:none}}
</style>
