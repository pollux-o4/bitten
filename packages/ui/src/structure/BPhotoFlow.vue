<script setup lang="ts">
/**
 * Structure: 사진 흐름 격자. 열 수(cols)를 받아 칸 폭(--cell)을 정하고, 안의 BPhotoGroup(날짜 묶음)들이
 * 칸이 적으면 같은 줄에 이어 놓이게 한다. 칸이 모두 같은 열 격자에 맞으므로 묶음이 나란해도 열이 어긋나지 않는다.
 * 열 수 계산은 화면(앱)이 맡는다 — 이 부품은 제 폭(v-model:width)을 재어 알리고, 받은 열 수대로 그린다.
 * 창 렌더링: 묶음은 화면 근처 줄만 그린다(장 수와 무관한 O(화면)). 열 수·목록이 바뀌면 보던 칸을 고정한 채 옛 자리에서 잇는다.
 */
import { nextTick, onBeforeUnmount, onMounted, provide, ref, toRef, watch } from 'vue';
import { cellSize, type GroupHandle, PHOTO_FLOW, ROW_GAP } from './photo-flow';
import { createRelayout } from './relayout';

const props = defineProps<{ cols: number }>();
/** 흐름 폭(px). 화면이 열 수를 정하는 데 쓴다. 재는 곳은 여기 하나. */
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
/** 첫 그림 전에는 잇지 않는다(열 수가 정해지는 과정은 보이지 않아야 한다). */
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

/** 폭·열 사이를 잰다. 폭이 그대로면 아무것도 바꾸지 않는다(높이 변화는 무시 — 다시 그리기 고리를 만들지 않는다). */
function readSize() {
  const el = root.value;
  if (!el) return;
  gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
  const w = el.getBoundingClientRect().width;
  if (w !== width.value) width.value = w;
}

/**
 * 프레임 루프(나눠 그리기): 한 프레임에 한 번 화면 근처 묶음의 목표를 다시 정하고, 화면 밖 여유분은 시간 예산만큼만 그린다.
 * 칸 하나 그리는 비용을 지난 프레임들에서 재어(지수 평균) 예산(칸 수)을 기기에 맞춘다 — 느린 기기는 적게, 빠른 기기는 많이.
 */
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
