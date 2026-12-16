<script setup lang="ts" generic="T extends { key: string }">
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, type VNode, watch } from 'vue';
import { EMPTY, PHOTO_FLOW, type Range, ROW_GAP, rowSpan, rowWindow, sameRange, stepRange } from './photo-flow';

const props = defineProps<{ label: string; cells: readonly T[] }>();
defineSlots<{ actions?: () => VNode[]; default: (p: { cell: T }) => VNode[] }>();
const flow = inject(PHOTO_FLOW);
if (!flow) throw new Error('BPhotoGroup must be inside BPhotoFlow');

const k = computed(() => rowSpan(props.cells.length, flow.cols.value));
const rows = computed(() => Math.ceil(props.cells.length / k.value));
const drawn = shallowRef<Range>(EMPTY);
let target: Range = EMPTY;
let core: Range = EMPTY;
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
watch(() => props.cells, flow.relayout, { flush: 'pre' });

const unregister = flow.register({ measure, step, settled });
let io: IntersectionObserver | undefined;
onMounted(() => {
  measure(true);
  // 화면 근처 묶음만 측정해 프레임당 작업을 보이는 수에 비례시킴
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
.pgrp__head{position:sticky;top:env(safe-area-inset-top);z-index:2;display:flex;align-items:center;gap:10px;min-height:36px;margin:0 0 6px;padding:0;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight);color:var(--ink);background:linear-gradient(var(--canvas) 72%,transparent)}
.pgrp__label{flex-shrink:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pgrp__cells{display:grid;grid-template-columns:repeat(var(--k),var(--cell));grid-template-rows:repeat(var(--rows),var(--cell));gap:var(--row-gap) var(--gap);-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.pgrp__cell{position:relative;display:grid;min-width:0}
@keyframes pgrp-in{from{opacity:0;transform:translateY(8px)}}
</style>
