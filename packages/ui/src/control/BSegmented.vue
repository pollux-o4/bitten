<script setup lang="ts" generic="T extends string | number">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';
import './neu.css';

/** Control: 여러 값 중 하나를 고르는 세그먼트. well은 움푹한 홈 안에서 선택 항목만 돌출하고, ink는 종이 위 낱말처럼 놓고 고른 낱말에 붓으로 밑줄을 긋는다(Surface 위). ←/→로 이동. */
const props = defineProps<{
  label: string;
  /** disabled: 보이되 고를 수 없는 칸(예: 꺼진 엔진). 화살표 이동도 건너뛴다. */
  options: readonly { value: T; label: string; icon?: IconName; disabled?: boolean }[];
  look?: 'well' | 'ink';
  /** 칸을 같은 폭으로 나눈다(좁은 자리에 나란히 둘 때: 글 길이로 칸이 들쭉날쭉하지 않게). */
  even?: boolean;
  /** 값이 없으면(섞인 묶음 등) 아무 항목도 고르지 않은 상태. 그때 키보드 진입점은 첫 항목. */
  modelValue: T | undefined;
}>();
const emit = defineEmits<{ 'update:modelValue': [value: T] }>();
const model = computed(() => props.modelValue);
const pick = (v: T) => emit('update:modelValue', v);
const tabStop = (o: { value: T }, i: number) =>
  o.value === model.value || (model.value === undefined && i === 0) ? 0 : -1;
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
  selected()?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
});
const move = (delta: number) => {
  const open = props.options.filter((o) => !o.disabled);
  const i = open.findIndex((o) => o.value === model.value);
  const next = open[(i + delta + open.length) % open.length];
  if (!next) return;
  pick(next.value);
  // 화살표로 고르면 포커스도 따라간다(로빙 tabindex: 이전 항목은 -1이 되어 포커스를 잃는다).
  void nextTick().then(() => selected()?.focus());
};
</script>
<template>
  <div ref="root" class="seg b-scroll-x" :class="[look === 'ink' ? 'ink' : 'field', { even }]" role="radiogroup" :aria-label="label" @keydown.right.prevent="move(1)" @keydown.left.prevent="move(-1)">
    <span v-if="thumb" class="seg__thumb" aria-hidden="true" :style="{ transform: `translateX(${thumb.x}px)`, width: `${thumb.w}px` }">
      <svg v-if="look === 'ink'" viewBox="0 0 100 8" preserveAspectRatio="none"><path d="M2 5.2C18 2.6 42 1.8 62 2.6c14 .6 26 .5 36-.8-9 2.8-22 3.6-37 3.3C40 4.8 20 5.6 4 7 2.4 7.1 1 5.6 2 5.2z" /></svg>
    </span>
    <button v-for="(o, i) in options" :key="o.value" type="button" role="radio" class="seg__opt"
      :class="{ on: o.value === model }" :aria-checked="o.value === model" :tabindex="tabStop(o, i)"
      :disabled="o.disabled" @click="pick(o.value)">
      <slot name="option" :option="o" :selected="o.value === model"><BIcon v-if="o.icon" :name="o.icon" :size="look === 'ink' ? 24 : 18" :class="{ 'b-ink': o.value === model }" />{{ o.label }}</slot>
    </button>
  </div>
</template>
<style scoped>
.seg{--sink:var(--inset-sm);position:relative;display:flex;gap:2px;padding:3px;border-radius:var(--r-pill);scroll-snap-type:x proximity;scroll-padding:3px}
.seg::-webkit-scrollbar{display:none}
.seg__opt{flex:1 0 auto;min-height:var(--touch);padding:0 12px;border:1px solid transparent;border-radius:var(--r-pill);background:none;color:var(--ink-muted);font:500 var(--fs-footnote) var(--font-sans);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;scroll-snap-align:center;transition:color var(--dur-fast),box-shadow var(--dur-fast),background var(--dur-fast)}
.seg__thumb{position:absolute;top:3px;bottom:3px;left:0;border-radius:var(--r-pill);background:var(--control);box-shadow:var(--raise-sm);transition:transform var(--dur-base) var(--ease-in-out),width var(--dur-base) var(--ease-in-out);pointer-events:none}
.seg__opt{position:relative}
.seg__opt:disabled{opacity:var(--dim-disabled);cursor:not-allowed}
.seg__opt.on{color:var(--tint-ink);font-weight:700}
.seg__opt:focus-visible{outline-offset:-2px}
.even .seg__opt{flex:1 1 0;min-width:0;padding:0 2px;white-space:nowrap}
.ink{padding:0;gap:0;border-radius:0}
/* 칸은 같은 폭: 그림 위, 이름 아래. 고르기 전에 그림으로 먼저 알아본다. */
.ink .seg__opt{flex:1 1 0;flex-direction:column;padding:6px 4px 14px;border:0}
.ink .seg__thumb{inset:auto auto 4px 0;height:7px;padding-inline:8px;box-sizing:border-box;border-radius:0;background:none;box-shadow:none;color:var(--tint)}
.ink .seg__thumb svg{max-width:56px;margin:0 auto;display:block;width:100%;height:100%;fill:currentColor}
</style>
