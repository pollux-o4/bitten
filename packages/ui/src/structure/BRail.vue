<script setup lang="ts" generic="T">
import { computed, onMounted, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useObserved } from '../measure/size';
import { RAIL, RAIL_DOTS_MAX, railAt, railFit, railPage, railStops } from './rail';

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
  const el = track.value;
  at.value = el ? railAt(el.scrollLeft, props.items.length, fit.value, el.scrollWidth - el.clientWidth) : 0;
};
// 폭이 바뀌면 멈춤 자리 수도 바뀐다: 지금 자리를 다시 잰다.
watch(fit, onScroll);
/** 마우스·트랙패드(hover 가능한 정밀 포인터)에서만 보이는 화살표: 한 화면씩, 양 끝에서는 꺼진다. */
const page = (dir: -1 | 1) => {
  const to = railPage(at.value, dir, props.items.length, fit.value);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  track.value?.scrollTo({ left: to * (fit.value.card + RAIL.gap), behavior: reduce ? 'auto' : 'smooth' });
};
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
    <template v-if="stops > 1">
      <button type="button" class="nav prev" :disabled="at === 0" :aria-label="t('rail.nav.prev')" @click="page(-1)"><BIcon name="chevron" :size="18" /></button>
      <button type="button" class="nav next" :disabled="at === stops - 1" :aria-label="t('rail.nav.next')" @click="page(1)"><BIcon name="chevron" :size="18" /></button>
    </template>
    <div v-if="stops > 1" class="dots" role="img" :aria-label="t('rail.dots.label', { n: at + 1, total: stops })">
      <template v-if="stops <= RAIL_DOTS_MAX"><span v-for="i in stops" :key="i" class="dot" :class="{ on: at === i - 1 }" /></template>
      <span v-else class="count">{{ at + 1 }} / {{ stops }}</span>
    </div>
  </div>
</template>
<style scoped>
.b-rail{--bleed:var(--pad-tile);position:relative;min-width:0}
/* 화살표: 터치 기기에는 없다(손가락으로 넘김). 마우스면 줄 위에 올릴 때 나타나고, 끝에서는 사라진다. */
.nav{display:none}
@media (hover:hover) and (pointer:fine){
  .nav{display:grid;place-items:center;position:absolute;top:calc(50% - 22px - 10px);width:var(--touch);height:var(--touch);padding:0;border:1px solid var(--glass-edge);border-radius:var(--r-pill);background:var(--glass-fill);backdrop-filter:var(--glass-blur);box-shadow:var(--glass-shadow);color:var(--ink);cursor:pointer;opacity:0;transition:opacity var(--dur-fast) ease}
  .prev{left:4px}
  .prev .b-icon{transform:scaleX(-1)}
  .next{right:4px}
  .b-rail:hover .nav:not(:disabled),.nav:focus-visible{opacity:1}
  .nav:disabled{pointer-events:none}
}
@media (prefers-reduced-motion:reduce){.nav{transition:none}}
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
