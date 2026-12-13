<script setup lang="ts" generic="T extends { key: string }">
/**
 * Structure: BPhotoFlow 안의 날짜 묶음. cells = 이 묶음의 칸들(key로 구분), 칸 하나는 기본 슬롯으로 그린다. 칸이 줄 폭보다 적으면 그만큼만 넓어져 옆 묶음과 한 줄에 선다.
 * 이름 줄은 스크롤 중 위에 붙고(바탕을 깔아 사진 위에서도 읽힌다), 오른쪽 #actions 자리에 묶음 조작을 둔다.
 * 창 렌더링: 줄 자리는 격자가 늘 잡아 두고(높이 고정, 흔들림 없음), 화면 근처 줄의 칸만 그린다. 칸이 늘고 줄면 흐름이 옛 자리에서 잇는다.
 */
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, type VNode, watch } from 'vue';
import { EMPTY, PHOTO_FLOW, type Range, ROW_GAP, rowSpan, rowWindow, sameRange, stepRange } from './photo-flow';

const props = defineProps<{ label: string; cells: readonly T[] }>();
defineSlots<{ actions?: () => VNode[]; default: (p: { cell: T }) => VNode[] }>();
const flow = inject(PHOTO_FLOW);
if (!flow) throw new Error('BPhotoGroup must be inside BPhotoFlow');

const k = computed(() => rowSpan(props.cells.length, flow.cols.value));
const rows = computed(() => Math.ceil(props.cells.length / k.value));
/** 그린 칸 범위(칸 단위). 목표(화면 위아래 여유까지)·핵심(지금 보이는 칸)을 향해 프레임마다 나눠 늘어난다. */
const drawn = shallowRef<Range>(EMPTY);
let target: Range = EMPTY;
let core: Range = EMPTY;
/** 그릴 칸: 그린 범위만, 격자 자리(줄·열)를 붙여서. 범위 밖 줄은 빈 자리로 남는다. */
const shown = computed(() => {
  const [from, to] = drawn.value;
  const n = k.value;
  return props.cells.slice(from, to).map((c, j) => {
    const i = from + j;
    return { c, i, area: `${Math.floor(i / n) + 1} / ${(i % n) + 1}` };
  });
});

const box = ref<HTMLElement>();
let near = false;
const toCells = (r: Range): Range => [r[0] * k.value, Math.min(r[1] * k.value, props.cells.length)];
function step(budget: number) {
  const { next, used } = stepRange(drawn.value, target, core, budget);
  if (!sameRange(next, drawn.value)) drawn.value = next;
  return used;
}
const settled = () => sameRange(drawn.value, target);
function measure(force = false) {
  const el = box.value;
  if (!el || (!near && !force)) return;
  const top = el.getBoundingClientRect().top;
  const pitch = flow?.pitch() ?? 0;
  target = toCells(rowWindow(top, rows.value, pitch, innerHeight));
  core = toCells(rowWindow(top, rows.value, pitch, innerHeight, 0));
  step(0); // 보이는 칸은 곧바로, 여유분은 흐름의 프레임 예산으로
  if (!settled()) flow?.schedule();
}
// 목록이 바뀌기 직전: 흐름에 알려 옛 자리를 기억하게 한다(열 수 변화는 흐름이 직접 안다).
watch(() => props.cells, flow.relayout, { flush: 'pre' });

const unregister = flow.register({ measure, step, settled });
let io: IntersectionObserver | undefined;
onMounted(() => {
  measure(true);
  // 화면 근처(위아래 한 화면)에 들어온 묶음만 스크롤마다 잰다: 묶음 수와 무관하게 프레임당 일은 보이는 묶음 수에 비례.
  io = new IntersectionObserver(
    ([e]) => {
      near = e?.isIntersecting ?? false;
      measure(true);
    },
    { rootMargin: '100% 0px' },
  );
  if (box.value) io.observe(box.value);
});
onBeforeUnmount(() => {
  io?.disconnect();
  unregister();
});
</script>
<template>
  <section class="pgrp" :style="{ '--n': cells.length, '--k': k, '--cols': flow.cols.value }" :aria-label="label">
    <h2 class="pgrp__head"><span class="pgrp__label">{{ label }}</span><slot name="actions" /></h2>
    <div ref="box" class="pgrp__cells" :data-k="k" :style="{ '--rows': rows, '--row-gap': `${ROW_GAP}px` }">
      <div v-for="v in shown" :key="v.c.key" class="pgrp__cell" :data-cell="v.c.key" :data-i="v.i" :style="{ gridArea: v.area }"><slot :cell="v.c" /></div>
    </div>
  </section>
</template>
<style scoped>
.pgrp{--n:1;--k:1;--cols:3;--gap:var(--gap-photo);--cell:calc((100cqw - (var(--cols) - 1) * var(--gap)) / var(--cols));width:calc(var(--k) * var(--cell) + (var(--k) - 1) * var(--gap));min-width:0;animation:pgrp-in var(--dur-enter) var(--ease-out) backwards}
.pgrp:nth-child(2){animation-delay:var(--stagger)}.pgrp:nth-child(3){animation-delay:calc(var(--stagger) * 2)}
/* 이름 줄은 낮게(28px). #actions 조작이 있으면 그 높이(터치 44px)만큼 늘어나 위아래 사진과 겹치지 않는다. */
.pgrp__head{position:sticky;top:env(safe-area-inset-top);z-index:2;display:flex;align-items:center;gap:10px;min-height:36px;margin:0 0 6px;padding:0;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight);color:var(--ink);background:linear-gradient(var(--canvas) 72%,transparent)}
.pgrp__label{flex-shrink:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* 줄 사이 = 더미 뒤 장이 비치는 틈(ROW_GAP, 피치 계산과 같은 상수). 줄 수만큼 자리를 늘 잡아 창 밖 줄이 비어도 높이가 그대로다. */
.pgrp__cells{display:grid;grid-template-columns:repeat(var(--k),var(--cell));grid-template-rows:repeat(var(--rows),var(--cell));gap:var(--row-gap) var(--gap);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
/* 칸 = 정사각 1×1 격자: 안의 타일(낱장·더미)이 칸을 꽉 채운다. 누름 피드백은 타일(BTile)이 맡는다. */
.pgrp__cell{position:relative;display:grid;min-width:0}
@keyframes pgrp-in{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){.pgrp{animation:none}}
</style>
