<script setup lang="ts" generic="T extends string | number">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import './neu.css';

/** Control: 여러 값 중 하나를 고르는 세그먼트. 움푹한 홈(well) 안에서 선택 항목만 돌출한다. ←/→로 이동. */
const props = defineProps<{ label: string; options: readonly { value: T; label: string }[] }>();
const model = defineModel<T>({ required: true });
const root = ref<HTMLElement>();
const selected = () => root.value?.querySelector<HTMLElement>('[aria-checked=true]') ?? null;
// 돌출 조각(thumb) 하나가 선택 항목 자리로 미끄러진다. 항목 폭이 달라도 되게 재서 transform·width만 바꾼다(O(1), 레이아웃 1회).
const thumb = ref<{ x: number; w: number } | null>(null);
const place = () => {
  const el = selected();
  thumb.value = el ? { x: el.offsetLeft, w: el.offsetWidth } : null;
};
let ro: ResizeObserver | undefined;
onMounted(() => {
  place();
  ro = new ResizeObserver(place);
  if (root.value) ro.observe(root.value);
});
onBeforeUnmount(() => ro?.disconnect());
// 선택 항목이 잘리면 보이도록 스크롤한다(VD-02).
watch(model, async () => {
  await nextTick();
  place();
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  selected()?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
});
const move = (delta: number) => {
  const i = props.options.findIndex((o) => o.value === model.value);
  const next = props.options[(i + delta + props.options.length) % props.options.length];
  if (next) model.value = next.value;
};
</script>
<template>
  <div ref="root" class="seg neu-well b-scroll-x" role="radiogroup" :aria-label="label" @keydown.right.prevent="move(1)" @keydown.left.prevent="move(-1)">
    <span v-if="thumb" class="seg__thumb" aria-hidden="true" :style="{ transform: `translateX(${thumb.x}px)`, width: `${thumb.w}px` }" />
    <button v-for="o in options" :key="o.value" type="button" role="radio" class="seg__opt"
      :class="{ on: o.value === model }" :aria-checked="o.value === model" :tabindex="o.value === model ? 0 : -1"
      @click="model = o.value">
      <slot name="option" :option="o" :selected="o.value === model">{{ o.label }}</slot>
    </button>
  </div>
</template>
<style scoped>
.seg{--sink:var(--neu-pressed-sm);position:relative;display:flex;gap:2px;padding:3px;border-radius:var(--r-control);scroll-snap-type:x proximity;scroll-padding:3px}
.seg::-webkit-scrollbar{display:none}
.seg__opt{flex:1 0 auto;min-height:var(--touch);padding:0 12px;border:1px solid transparent;border-radius:calc(var(--r-control) - 3px);background:none;color:var(--ink-muted);font:500 var(--fs-footnote) var(--font-sans);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;scroll-snap-align:center;transition:color var(--dur-fast),box-shadow var(--dur-fast),background var(--dur-fast)}
.seg__thumb{position:absolute;top:3px;bottom:3px;left:0;border-radius:calc(var(--r-control) - 3px);background:var(--neu-control);box-shadow:var(--neu-raised-sm);transition:transform var(--dur-base) var(--ease-in-out),width var(--dur-base) var(--ease-in-out);pointer-events:none}
.seg__opt{position:relative}
.seg__opt.on{color:var(--tint-ink);font-weight:700}
.seg__opt:focus-visible{outline-offset:-2px}
</style>
