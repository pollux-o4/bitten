<script setup lang="ts">
import BStatusPip, { type StatusTone } from './BStatusPip.vue';

/**
 * Structure: 접는 카드 한 장. 결론 한 줄(머리)과 근거(본문). 높이는 grid 행으로 보간해 측정 없이 펼친다.
 * tone은 표식(BStatusPip)과 요약 글자색을 정한다. foldable이 아니면 펼치지 않는다. 차례 지연은 delay(ms)로 받는다.
 */

const props = withDefaults(
  defineProps<{
    title: string;
    summary?: string | undefined;
    tone: StatusTone;
    foldable?: boolean;
    delay?: number;
  }>(),
  { delay: 0 },
);
const open = defineModel<boolean>('open', { default: false });
const toggle = () => {
  if (props.foldable) open.value = !open.value;
};
</script>
<template>
  <section class="fold-card" :data-tone="tone" :style="{ '--d': `${delay}ms` }">
    <component :is="foldable ? 'button' : 'div'" :type="foldable ? 'button' : undefined" class="head" :aria-expanded="foldable ? open : undefined" @click="toggle">
      <BStatusPip :tone="tone" :delay="delay" />
      <span class="title">{{ title }}</span>
      <span v-if="summary" class="summary">{{ summary }}</span>
      <svg v-if="foldable" class="chev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
    </component>
    <div v-if="foldable" class="body" :inert="!open || undefined">
      <div class="body-in"><div class="content"><slot /></div></div>
    </div>
  </section>
</template>
<style scoped>
.fold-card{--c:var(--ink-muted);border:1px solid var(--tile-edge);border-radius:var(--r-tile);background:var(--tile);box-shadow:var(--tile-shadow);overflow:hidden}
.fold-card[data-tone=ok]{--c:var(--success)}
.fold-card[data-tone=warn]{--c:var(--warning);--glow:var(--p-amber-400)}
.head{box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:54px;padding:0 var(--pad-tile,16px);border:0;background:none;font:inherit;color:var(--ink);text-align:left;-webkit-tap-highlight-color:transparent;transition:background-color var(--dur-fast) var(--ease-out)}
button.head{cursor:pointer}
@media (hover:hover){button.head:hover{background:color-mix(in srgb,var(--ink) 3%,transparent)}}
button.head:active{background:color-mix(in srgb,var(--ink) 5%,transparent)}
.head:focus{outline:none}
.head:focus-visible{outline:2px solid var(--tint);outline-offset:-2px;border-radius:var(--r-tile)}
.title{flex:1;min-width:0;font-size:var(--fs-body);font-weight:650;letter-spacing:-.015em}
.fold-card[data-tone=busy] .title{font-weight:500;color:var(--ink-muted)}
.summary{font-size:var(--fs-footnote);font-weight:600;color:var(--c);font-variant-numeric:tabular-nums;white-space:nowrap}
.fold-card[data-tone=idle] .summary,.fold-card[data-tone=busy] .summary{color:var(--ink-muted);font-weight:500}
.chev{flex:none;margin-right:-2px;color:var(--ink-muted);transition:transform var(--dur-base) var(--ease-out)}
.chev path{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.head[aria-expanded=true] .chev{transform:rotate(180deg)}
/* 열림: 면이 자라고 내용은 조금 늦게 흐림→선명. 닫힘: 내용 먼저, 면은 빠르게. */
.body{display:grid;grid-template-rows:0fr;transition:grid-template-rows var(--dur-fade) var(--ease-out)}
.head[aria-expanded=true]+.body{grid-template-rows:1fr;transition-duration:var(--dur-slow)}
.body-in{min-height:0;overflow:hidden;opacity:0;filter:blur(4px);transform:translateY(-4px);transition:opacity var(--dur-fast) ease,filter var(--dur-fast) ease,transform var(--dur-fade) var(--ease-out)}
.head[aria-expanded=true]+.body .body-in{opacity:1;filter:none;transform:none;transition:opacity var(--dur-base) ease calc(var(--dur-fast) / 2),filter var(--dur-base) ease calc(var(--dur-fast) / 2),transform var(--dur-slow) var(--ease-out) calc(var(--dur-fast) / 3)}
.content{margin:0 var(--pad-tile,16px);padding:14px 0 16px;border-top:1px solid var(--tile-edge)}
/* 등장 안무: 카드가 차례로 떠오르고(--d), 표식(BStatusPip)이 결론을 찍은 뒤 요약이 자리 잡는다. 시트를 열 때 한 번만. */
.fold-card{animation:rise var(--dur-enter) var(--ease-out) var(--d) both}
.fold-card[data-tone=ok] .summary,.fold-card[data-tone=warn] .summary{animation:settle var(--dur-enter) var(--ease-out) calc(var(--d) + var(--dur-base)) both}
@keyframes rise{from{opacity:0;transform:translateY(6px)}}
@keyframes settle{from{opacity:0;transform:translateX(4px);filter:blur(2px)}}
@media (prefers-reduced-motion:reduce){.body,.body-in,.chev{transition:none}.fold-card,.fold-card .summary{animation:none}}
</style>
