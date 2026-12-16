<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useAnchored } from '../measure/anchored';
import { dropSpot } from '../measure/popover-spot';
import './neu.css';
import { splitPath, wordFilter } from './path';

const props = defineProps<{ label: string; options: readonly string[] }>();
const value = defineModel<string>({ required: true });

const id = useId();
const open = ref(false);
const query = ref('');
const active = ref(0);
const search = ref<HTMLInputElement>();
const list = ref<HTMLUListElement>();
const trigger = ref<HTMLButtonElement>();
const panel = ref<HTMLElement>();
/** 목록은 칸 아래(모자라면 위)에 떠서 열린다: 담고 있는 시트·아래 내용은 움직이지 않는다. */
const spot = useAnchored(open, trigger, panel, (r, view) => dropSpot(r, 360, view));
function show(el: Element) {
  // 최상위 층(top layer)에 띄워 시트의 overflow에 잘리지 않게.
  (el as HTMLElement).showPopover?.();
}

/** 선택지가 바뀔 때만 다시 만드는 것: 이름·폴더 나눔, 소문자 색인, 소속 집합. 입력마다는 거르기만 한다. */
const items = computed(() => props.options.map((value) => ({ value, ...splitPath(value) })));
const filter = computed(() => wordFilter(items.value, (o) => o.value));
const known = computed(() => new Set(props.options));
const current = computed(() => splitPath(value.value));
const missing = computed(() => !!value.value && !known.value.has(value.value));
const shown = computed(() => filter.value(query.value));
watch(shown, () => {
  active.value = 0;
});

async function toggle() {
  open.value = !open.value;
  if (!open.value) return;
  query.value = '';
  active.value = Math.max(0, props.options.indexOf(value.value));
  await nextTick();
  // 포커스·스크롤이 담고 있는 시트까지 움직이지 않게: 목록 안에서만 맞춘다.
  search.value?.focus({ preventScroll: true });
  scrollActive();
}
function choose(v: string) {
  value.value = v;
  open.value = false;
}
function scrollActive() {
  const box = list.value;
  const el = box?.children[active.value] as HTMLElement | undefined;
  if (!box || !el) return;
  if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop;
  else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)
    box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight;
}
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = shown.value.length;
    if (n) active.value = (active.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    scrollActive();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const v = shown.value[active.value];
    if (v) choose(v.value);
  } else if (e.key === 'Escape') {
    // 목록만 닫는다: 담고 있는 시트까지 닫히지 않게.
    e.stopPropagation();
    open.value = false;
  }
}
</script>
<template>
  <div class="combo">
    <button ref="trigger" type="button" class="combo__value neu" :class="{ open }" :aria-expanded="open" :aria-controls="`${id}-list`"
      :aria-label="t('combo.current.label', { label, value: value || t('combo.value.none') })" @click="toggle">
      <span class="combo__text">
        <b>{{ current.name || t('combo.pick.label') }}</b>
        <small v-if="current.dir">{{ current.dir }}</small>
      </span>
      <span class="combo__count">{{ t('combo.count.of', { count: options.length }) }}</span>
      <BIcon name="chevron" :size="16" class="combo__chev" />
    </button>
    <p v-if="missing" class="combo__warn" role="note">
      <BIcon name="alert" :size="16" />{{ t('combo.value.unknown') }}
    </p>
    <Transition name="v-pop" @enter="show"><div v-if="open" ref="panel" popover="manual" class="combo__panel neu-well" :style="spot" :data-up="spot['--top'] === 'auto' || undefined">
      <label class="combo__search">
        <BIcon name="search" :size="16" />
        <input ref="search" v-model="query" type="search" role="combobox" :aria-label="t('combo.search.label', { label })" aria-autocomplete="list"
          :aria-controls="`${id}-list`" :aria-expanded="true" :aria-activedescendant="shown.length ? `${id}-${active}` : undefined"
          :placeholder="t('combo.search.placeholder')" autocomplete="off" spellcheck="false" enterkeyhint="done" @keydown="key" />
      </label>
      <ul :id="`${id}-list`" ref="list" role="listbox" :aria-label="label" class="combo__list b-scroll-y">
        <li v-for="(o, i) in shown" :id="`${id}-${i}`" :key="o.value" role="option" :aria-selected="o.value === value"
          class="combo__opt" :class="{ active: i === active, on: o.value === value }" @pointerenter="active = i" @click="choose(o.value)">
          <span class="combo__text"><b>{{ o.name }}</b><small v-if="o.dir">{{ o.dir }}</small></span>
          <BIcon v-if="o.value === value" name="check" :size="16" />
        </li>
        <li v-if="!shown.length" class="combo__none" role="presentation">{{ t('combo.search.none', { query }) }}</li>
      </ul>
    </div></Transition>
  </div>
</template>
<style scoped>
.combo{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0}
.combo__value{display:flex;align-items:center;gap:10px;width:100%;min-height:var(--touch);padding:8px 14px;border-radius:var(--r-control);font:inherit;color:var(--ink);text-align:left;cursor:pointer}
.combo__value:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.combo__text{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.combo__text b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.combo__text small{font-size:var(--fs-caption);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.combo__count{flex:none;font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.combo__chev{flex:none;color:var(--ink-muted);transform:rotate(90deg);transition:transform var(--dur-fast) var(--ease-out)}
.combo__value.open .combo__chev{transform:rotate(-90deg)}
.combo__warn{display:flex;align-items:center;gap:6px;margin:0;font-size:var(--fs-footnote);color:var(--warning)}
/* 떠 있는 목록: 전환은 공용 v-pop(UI-006). 시트는 그대로. */
.combo__panel{--top:auto;--bottom:auto;--left:0;--width:auto;--max-h:360px;--origin:top center;position:fixed;inset:var(--top) auto var(--bottom) var(--left);width:var(--width);margin:0;box-sizing:border-box;display:flow-root;padding:8px;border-radius:var(--r-control);background:var(--canvas);box-shadow:var(--glass-shadow);transform-origin:var(--origin);overflow:visible}
.combo__search{margin-bottom:4px;display:flex;align-items:center;gap:8px;min-height:var(--touch);padding:0 8px;color:var(--ink-muted)}
.combo__search input{flex:1;min-width:0;border:0;background:none;outline:0;font:var(--fs-body)/1.4 var(--font-sans);color:var(--ink)}
.combo__search input::placeholder{color:var(--ink-muted)}
.combo__list{position:relative;list-style:none;margin:0;padding:0;max-height:calc(var(--max-h,360px) - 16px - var(--touch) - 4px)}
.combo__search input::-webkit-search-cancel-button{display:none}
.combo__opt{display:flex;align-items:center;gap:8px;min-height:var(--touch);padding:6px 10px;border-radius:calc(var(--r-control) * .6);cursor:pointer}
.combo__opt.active{background:color-mix(in srgb,var(--ink) 7%,transparent)}
.combo__opt.on{color:var(--tint-ink)}
.combo__opt.on small{color:inherit;opacity:.8}
.combo__none{padding:10px;font-size:var(--fs-footnote);color:var(--ink-muted)}
</style>
