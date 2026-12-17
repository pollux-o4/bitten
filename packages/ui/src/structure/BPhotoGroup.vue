<script setup lang="ts" generic="T extends { key: string; ratio?: number }">
import { computed, inject, onBeforeUnmount, onMounted, ref, shallowRef, type VNode, watch } from 'vue';
import { EMPTY, justify, offsetWindow, PHOTO_FLOW, type Range, sameRange, stepRange } from './photo-flow';

const props = defineProps<{ label: string; cells: readonly T[] }>();
defineSlots<{ actions?: () => VNode[]; default: (p: { cell: T }) => VNode[] }>();
const flow = inject(PHOTO_FLOW);
if (!flow) throw new Error('BPhotoGroup must be inside BPhotoFlow');

/** GAL-001 원본 비율 줄 배치. 칸 수·폭·밀도가 바뀔 때만 다시 계산(O(n)). */
const plan = computed(() =>
  justify(
    props.cells.map((c) => c.ratio ?? 1),
    flow.width.value,
    flow.target.value,
    flow.gap.value,
  ),
);
const rowOf = computed(() => {
  const at: number[] = [];
  plan.value.rows.forEach((r, ri) => {
    for (let i = r.start; i < r.end; i++) at[i] = ri;
  });
  return at;
});
const drawn = shallowRef<Range>(EMPTY);
let target: Range = EMPTY;
let core: Range = EMPTY;
const shown = computed(() => {
  const [from, to] = drawn.value;
  const { rows, x, w } = plan.value;
  return props.cells.slice(from, to).map((c, j) => {
    const i = from + j;
    const r = rows[rowOf.value[i] ?? 0];
    return {
      c,
      i,
      style: {
        left: `${x[i] ?? 0}px`,
        top: `${r?.top ?? 0}px`,
        width: `${w[i] ?? 0}px`,
        height: `${r?.h ?? 0}px`,
        '--row': Math.min(rowOf.value[i] ?? 0, 5),
      },
    };
  });
});

const box = ref<HTMLElement>();
let near = false;
/** 줄 범위 → 칸 범위 */
const toCells = (r: Range): Range => {
  const rows = plan.value.rows;
  if (r[1] <= r[0]) return EMPTY;
  return [rows[r[0]]?.start ?? 0, rows[r[1] - 1]?.end ?? 0];
};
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
  const rows = plan.value.rows;
  target = toCells(offsetWindow(top, rows, innerHeight));
  core = toCells(offsetWindow(top, rows, innerHeight, 0));
  step(0); // 보이는 칸은 곧바로, 여유분은 흐름의 프레임 예산으로
  if (!settled()) flow?.schedule();
}
watch(() => props.cells, flow.relayout, { flush: 'pre' });

const unregister = flow.register({
  measure,
  step,
  settled,
  box: () => box.value,
  offset: (i) => plan.value.rows[rowOf.value[i] ?? -1]?.top ?? null,
});
let io: IntersectionObserver | undefined;
const entering = ref(true);
onMounted(() => {
  setTimeout(() => (entering.value = false), 700);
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
  <section class="pgrp" :class="{ entering }" :style="{ width: `${plan.width}px` }" :aria-label="label">
    <h2 class="pgrp__head"><span class="pgrp__label">{{ label }}</span><slot name="actions" /></h2>
    <div ref="box" class="pgrp__cells" :style="{ height: `${plan.height}px` }">
      <div v-for="v in shown" :key="v.c.key" class="pgrp__cell" :data-cell="v.c.key" :data-i="v.i" :style="v.style"><slot :cell="v.c" /></div>
    </div>
  </section>
</template>
<style scoped>
.pgrp{min-width:min(100%,160px);max-width:100%}
.pgrp__head{position:sticky;top:env(safe-area-inset-top);z-index:2;display:flex;align-items:center;gap:10px;min-height:36px;margin:0 0 6px;padding:0;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight);color:var(--ink);background:linear-gradient(var(--canvas) 72%,transparent)}
.pgrp__label{flex-shrink:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pgrp__cells{position:relative;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.pgrp__cell{position:absolute;display:grid;min-width:0}
/* 처음 펼칠 때만 줄마다 조금씩 늦게(스크롤로 새로 그려지는 칸은 그대로) */
.pgrp.entering .pgrp__cell{animation:pgrp-cell var(--dur-enter) var(--ease-out) backwards;animation-delay:calc(var(--row) * 40ms)}
@keyframes pgrp-cell{from{opacity:0;transform:translateY(6px)}}
@media (prefers-reduced-motion: reduce){@keyframes pgrp-cell{from{opacity:0}}}
</style>
