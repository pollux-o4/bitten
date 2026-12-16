<script setup lang="ts" generic="T">
import { computed, onMounted, ref } from 'vue';
import { useObserved } from '../measure/size';
import { RAIL, railFit } from './rail';

/**
 * 넘기는 카드 줄(UI-007): 폭을 재서 railFit으로 카드 폭을 정한다 — 다 들어가면 고르게 나눠 넘기지 않고,
 * 넘치면 한 장씩 맞춰 멈추고 다음 카드가 엿보인다. 줄은 칸 여백(--pad-tile)까지 번져 카드가 칸 끝에서 잘리지 않는다.
 */
const props = defineProps<{ items: readonly T[]; itemKey: (item: T) => string; label: string }>();
const box = ref<HTMLElement>();
const width = ref(0);
useObserved(box, (el) => {
  width.value = el.clientWidth;
});
// 첫 그림부터 맞는 폭: 관찰 콜백(다음 프레임)을 기다리면 카드 폭이 한 번 바뀌어 흔들린다.
onMounted(() => {
  width.value = box.value?.clientWidth ?? 0;
});
const fit = computed(() => railFit(props.items.length, width.value));
const style = computed(() => ({
  '--rail-gap': `${RAIL.gap}px`,
  ...(fit.value.card ? { '--rail-card': `${fit.value.card}px` } : {}),
}));
</script>
<template>
  <div ref="box" class="b-rail" :style="style">
    <ul class="track b-scroll-x" :class="{ scrolls: fit.scrolls }" :aria-label="label">
      <li v-for="(item, i) in items" :key="itemKey(item)" class="cell"><slot :item="item" :index="i" /></li>
    </ul>
  </div>
</template>
<style scoped>
.b-rail{--bleed:var(--pad-tile);min-width:0}
.track{display:grid;grid-auto-flow:column;grid-auto-columns:var(--rail-card,min(80%,280px));gap:var(--rail-gap);margin:0 calc(-1*var(--bleed));padding:2px var(--bleed) 4px;list-style:none}
.track.scrolls{scroll-snap-type:x mandatory;scroll-padding-inline:var(--bleed)}
.cell{scroll-snap-align:start;min-width:0}
</style>
