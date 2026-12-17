<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';
import { cellSize, clampRatio, type GroupHandle, PHOTO_FLOW } from './photo-flow';
import { createRelayout } from './relayout';

const props = withDefaults(
  defineProps<{
    cols: number;
    /** 칸 비율 평균(가로/세로). 밀도 단계 = 한 줄에 놓이는 평균 장 수가 되도록 목표 줄 높이를 맞춘다 */
    ratio?: number;
  }>(),
  { ratio: 1 },
);
const width = defineModel<number>('width', { default: 0 });

const root = ref<HTMLElement>();
const gap = ref(0);
const groups = new Set<GroupHandle>();
/** 밀도(열 수)가 정하는 목표 줄 높이: 평균 비율 사진이 한 줄에 cols장 놓이는 높이. */
const target = computed(() => cellSize(width.value, props.cols, gap.value) / clampRatio(props.ratio));
const measureAll = (force = true) => {
  for (const g of groups) g.measure(force);
};
/** 첫 그림 전에는 열 수 결정 과정이 보이지 않도록 잇지 않음. */
let painted = false;
const relayout = createRelayout({
  root: () => root.value,
  measureAll: () => measureAll(),
  offset: (box, i) => {
    for (const g of groups) if (g.box() === box) return g.offset(i);
    return null;
  },
  animate: () => painted,
});

provide(PHOTO_FLOW, {
  width,
  gap,
  target,
  register(g) {
    groups.add(g);
    return () => groups.delete(g);
  },
  relayout: relayout.begin,
  schedule,
});
// 밀도를 바꿀 때만 잇는다. 폭 변화(스크롤 잠금·창 크기)는 조용히 다시 배치.
watch(() => props.cols, relayout.begin, { flush: 'pre' });
// 창 크기·회전으로 폭이 바뀌어도 칸이 순간이동하지 않고 새 자리로 미끄러진다(겹쳐 와도 지금 자리에서 이어감)
watch(width, (w, was) => was && Math.abs(w - was) > 1 && relayout.begin(), { flush: 'pre' });

/** 높이 변화는 무시해 무한 재측정 고리 방지. */
function readSize() {
  const el = root.value;
  if (!el) return;
  gap.value = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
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
