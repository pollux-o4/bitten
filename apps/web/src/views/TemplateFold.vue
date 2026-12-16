<script setup lang="ts">
// 시트의 접는 카드 한 장: 결론 한 줄(머리)과 근거(본문). 높이는 grid 행으로 보간해 측정 없이 펼친다.
// tone은 표식 색만 정한다(ok·warn·idle·busy). 본문이 없으면 펼치지 않는다.
const props = defineProps<{
  title: string;
  summary?: string | undefined;
  tone: 'ok' | 'warn' | 'idle' | 'busy';
  foldable?: boolean;
}>();
const open = defineModel<boolean>('open', { default: false });
const toggle = () => {
  if (props.foldable) open.value = !open.value;
};
</script>
<template>
  <section class="fold-card" :data-tone="tone">
    <component :is="foldable ? 'button' : 'div'" :type="foldable ? 'button' : undefined" class="head" :aria-expanded="foldable ? open : undefined" @click="toggle">
      <span class="pip" aria-hidden="true"><slot name="pip" /></span>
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
.head{display:flex;align-items:center;gap:10px;width:100%;min-height:54px;padding:0 var(--pad-tile,16px);border:0;background:none;font:inherit;color:var(--ink);text-align:left;-webkit-tap-highlight-color:transparent;transition:background-color var(--dur-fast) var(--ease-out)}
button.head{cursor:pointer}
@media (hover:hover){button.head:hover{background:color-mix(in srgb,var(--ink) 3%,transparent)}}
button.head:active{background:color-mix(in srgb,var(--ink) 5%,transparent)}
.head:focus{outline:none}
.head:focus-visible{outline:2px solid var(--tint);outline-offset:-2px;border-radius:var(--r-tile)}
.pip{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;color:var(--c);background:color-mix(in srgb,var(--glow,var(--c)) 20%,transparent)}
.fold-card[data-tone=idle] .pip{background:none;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 22%,transparent)}
.fold-card[data-tone=busy] .pip{width:8px;height:8px;margin:0 7px;background:var(--ink-muted);animation:pulse 1.2s ease-in-out infinite}
.title{flex:1;min-width:0;font-size:var(--fs-body);font-weight:650;letter-spacing:-.015em}
.fold-card[data-tone=busy] .title{font-weight:500;color:var(--ink-muted)}
.summary{font-size:var(--fs-footnote);font-weight:600;color:var(--c);font-variant-numeric:tabular-nums;white-space:nowrap}
.fold-card[data-tone=idle] .summary,.fold-card[data-tone=busy] .summary{color:var(--ink-muted);font-weight:500}
.chev{flex:none;margin-right:-2px;color:var(--ink-muted);transition:transform var(--dur-base) var(--ease-out)}
.chev path{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.head[aria-expanded=true] .chev{transform:rotate(180deg)}
/* 열림: 면이 자라고 내용은 조금 늦게 흐림→선명. 닫힘: 내용 먼저, 면은 빠르게. */
.body{display:grid;grid-template-rows:0fr;transition:grid-template-rows 220ms var(--ease-out)}
.head[aria-expanded=true]+.body{grid-template-rows:1fr;transition-duration:var(--dur-slow)}
.body-in{min-height:0;overflow:hidden;opacity:0;filter:blur(4px);transform:translateY(-4px);transition:opacity 120ms ease,filter 120ms ease,transform 220ms var(--ease-out)}
.head[aria-expanded=true]+.body .body-in{opacity:1;filter:none;transform:none;transition:opacity var(--dur-base) ease 60ms,filter var(--dur-base) ease 60ms,transform var(--dur-slow) var(--ease-out) 40ms}
.content{margin:0 var(--pad-tile,16px);padding:14px 0 16px;border-top:1px solid var(--tile-edge)}
/* 등장 안무: 카드가 차례로 떠오르고(--d), 각 카드의 표식이 부풀며 결론을 찍는다. 시트를 열 때 한 번만. */
.fold-card{animation:rise 360ms var(--ease-out) var(--d,0ms) both}
.fold-card[data-tone=ok] .pip,.fold-card[data-tone=warn] .pip{animation:pop 420ms var(--ease-out) calc(var(--d,0ms) + 120ms) both}
.fold-card[data-tone=ok] .summary,.fold-card[data-tone=warn] .summary{animation:settle 320ms var(--ease-out) calc(var(--d,0ms) + 260ms) both}
@keyframes rise{from{opacity:0;transform:translateY(6px)}}
@keyframes pop{0%{transform:scale(.6);opacity:0;box-shadow:0 0 0 0 color-mix(in srgb,var(--glow,var(--c)) 45%,transparent)}60%{transform:scale(1.06);opacity:1}100%{transform:none;box-shadow:0 0 0 8px transparent}}
@keyframes settle{from{opacity:0;transform:translateX(4px);filter:blur(2px)}}
@keyframes pulse{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.body,.body-in,.chev{transition:none}.fold-card,.fold-card .pip,.fold-card .summary{animation:none}}
</style>
