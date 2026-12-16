<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, provide, ref, toRef, watch } from 'vue';
import { cellSize, type GroupHandle, PHOTO_FLOW, ROW_GAP } from './photo-flow';
import { createRelayout } from './relayout';

const props = defineProps<{ cols: number }>();
const width = defineModel<number>('width', { default: 0 });

const root = ref<HTMLElement>();
let gap = 0;
const groups = new Set<GroupHandle>();
const pitch = () => {
  const cell = cellSize(width.value, props.cols, gap);
  return cell ? cell + ROW_GAP : 0;
};
const measureAll = (force = true) => {
  for (const g of groups) g.measure(force);
};
/** 첫 그림 전에는 열 수 결정 과정이 보이지 않도록 잇지 않음. */
let painted = false;
const relayout = createRelayout({
  root: () => root.value,
  measureAll: () => measureAll(),
  pitch,
  animate: () => painted,
});

provide(PHOTO_FLOW, {
  cols: toRef(props, 'cols'),
  pitch,
  register(g) {
    groups.add(g);
    return () => groups.delete(g);
  },
  relayout: relayout.begin,
  schedule,
});
watch(() => props.cols, relayout.begin, { flush: 'pre' });

/** 높이 변화는 무시해 무한 재측정 고리 방지. */
function readSize() {
  const el = root.value;
  if (!el) return;
  gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
  const w = el.getBoundingClientRect().width;
  if (w !== width.value) width.value = w;
}

const FRAME_BUDGET_MS = 4;
let perCell = 1;
let frame = 0;
function schedule() {
  if (!frame) frame = requestAnimationFrame(tick);
}
async function tick() {
  frame = 0;
  measureAll(false);
  const budget = Math.max(1, Math.min(48, Math.floor(FRAME_BUDGET_MS / perCell)));
  const t0 = performance.now();
  let used = 0;
  for (const g of groups) if (used < budget) used += g.step(budget - used);
  if (used) {
    await nextTick();
    perCell = perCell * 0.7 + ((performance.now() - t0) / used) * 0.3;
  }
  for (const g of groups) if (!g.settled()) return schedule();
}
const onScroll = schedule;
let ro: ResizeObserver | undefined;
onMounted(() => {
  readSize(); // 그리기 전에 같은 틱에서: 첫 프레임부터 맞는 열 수
  measureAll();
  ro = new ResizeObserver(readSize);
  if (root.value) ro.observe(root.value);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  requestAnimationFrame(() => (painted = true));
});
onBeforeUnmount(() => {
  ro?.disconnect();
  cancelAnimationFrame(frame);
  removeEventListener('scroll', onScroll);
  removeEventListener('resize', onScroll);
});
</script>
<template>
  <div ref="root" class="pflow"><slot /></div>
</template>
<style scoped>
.pflow{--r-tile:var(--r-photo);--tile-shadow:none;container-type:inline-size;display:flex;flex-wrap:wrap;column-gap:var(--gap-photo);row-gap:20px;align-items:flex-start;touch-action:pan-y}
</style>
