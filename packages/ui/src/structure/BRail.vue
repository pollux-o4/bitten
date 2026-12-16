<script setup lang="ts" generic="T">
import { computed, onMounted, ref, watch } from 'vue';
import { t } from '../copy';
import { useObserved } from '../measure/size';
import { RAIL, RAIL_DOTS_MAX, railAt, railFit, railStops } from './rail';

/**
 * 넘기는 카드 줄(UI-007): 폭을 재서 railFit으로 카드 폭을 정한다 — 다 들어가면 고르게 나눠 넘기지 않고,
 * 넘치면 한 장씩 맞춰 멈추고 다음 카드가 엿보인다. 줄은 칸 여백(--pad-tile)까지 번져 카드가 칸 끝에서 잘리지 않는다.
 */
const props = defineProps<{ items: readonly T[]; itemKey: (item: T) => string; label: string }>();
const box = ref<HTMLElement>();
const track = ref<HTMLElement>();
const at = ref(0);
const width = ref(0);
useObserved(box, (el) => {
  width.value = el.clientWidth;
});
// 첫 그림부터 맞는 폭: 관찰 콜백(다음 프레임)을 기다리면 카드 폭이 한 번 바뀌어 흔들린다.
onMounted(() => {
  width.value = box.value?.clientWidth ?? 0;
});
const fit = computed(() => railFit(props.items.length, width.value));
/** 점: 몇 개 있는지와 지금 자리를 알린다(넘칠 때만). 넘기기는 손가락·스크롤로 — 점은 알림일 뿐 누름 자리가 아니다. */
const stops = computed(() => railStops(props.items.length, fit.value));
const onScroll = () => {
  at.value = railAt(track.value?.scrollLeft ?? 0, props.items.length, fit.value);
};
// 폭이 바뀌면 멈춤 자리 수도 바뀐다: 지금 자리를 다시 잰다.
watch(fit, onScroll);
const style = computed(() => ({
  '--rail-gap': `${RAIL.gap}px`,
  ...(fit.value.card ? { '--rail-card': `${fit.value.card}px` } : {}),
}));
</script>
<template>
  <div ref="box" class="b-rail" :style="style">
    <ul ref="track" class="track b-scroll-x" @scroll.passive="onScroll" :class="{ scrolls: fit.scrolls }" :aria-label="label">
      <li v-for="(item, i) in items" :key="itemKey(item)" class="cell"><slot :item="item" :index="i" /></li>
    </ul>
    <div v-if="stops > 1" class="dots" role="img" :aria-label="t('rail.dots.label', { n: at + 1, total: stops })">
      <template v-if="stops <= RAIL_DOTS_MAX"><span v-for="i in stops" :key="i" class="dot" :class="{ on: at === i - 1 }" /></template>
      <span v-else class="count">{{ at + 1 }} / {{ stops }}</span>
    </div>
  </div>
</template>
<style scoped>
.b-rail{--bleed:var(--pad-tile);min-width:0}
.track{display:grid;grid-auto-flow:column;grid-auto-columns:var(--rail-card,min(80%,280px));gap:var(--rail-gap);margin:0 calc(-1*var(--bleed));padding:2px var(--bleed) 4px;list-style:none}
.track.scrolls{scroll-snap-type:x mandatory;scroll-padding-inline:var(--bleed)}
.dots{display:flex;justify-content:center;align-items:center;gap:6px;height:16px;margin-top:4px}
/* 켜진 점은 길쭉한 알약으로 늘어난다. */
.dot{width:6px;height:6px;border-radius:var(--r-pill);background:var(--ink-muted);opacity:.4;transition:width var(--dur-fast) ease,opacity var(--dur-fast) ease}
.dot.on{width:16px;opacity:1;background:var(--ink)}
.count{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.dot{transition:none}}
.cell{scroll-snap-align:start;min-width:0}
</style>
