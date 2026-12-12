<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import './neu.css';
import { splitPath, wordFilter } from './path';

/**
 * Control: 정해진 목록에서 고르는 칸(모델 파일·샘플러 등). 타이핑 대신 찾아서 고른다 — 오타가 날 수 없다.
 * 누르면 아래로 찾기 칸과 목록이 펼쳐진다(팝오버가 아니라 제자리 펼침이라 타일에 잘리지 않는다).
 * 경로가 있는 값은 파일 이름을 크게, 폴더를 작게 보인다. 목록에 없는 현재 값은 경고로 알린다.
 * 키보드: ↑/↓ 이동 · Enter 고르기 · Esc 닫기 (ARIA combobox + listbox).
 */
const props = defineProps<{ label: string; options: readonly string[] }>();
const value = defineModel<string>({ required: true });

const id = useId();
const open = ref(false);
const query = ref('');
const active = ref(0);
const search = ref<HTMLInputElement>();
const list = ref<HTMLUListElement>();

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
  search.value?.focus();
  scrollActive();
}
function choose(v: string) {
  value.value = v;
  open.value = false;
}
function scrollActive() {
  list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' });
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
    <button type="button" class="combo__value neu" :class="{ open }" :aria-expanded="open" :aria-controls="`${id}-list`"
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
    <Transition name="v-fold"><div v-if="open" class="combo__panel neu-well">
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
.combo__panel{display:grid;gap:4px;padding:8px;border-radius:var(--r-control)}
.combo__search{display:flex;align-items:center;gap:8px;min-height:var(--touch);padding:0 8px;color:var(--ink-muted)}
.combo__search input{flex:1;min-width:0;border:0;background:none;outline:0;font:var(--fs-body)/1.4 var(--font-sans);color:var(--ink)}
.combo__search input::placeholder{color:var(--ink-muted)}
.combo__list{list-style:none;margin:0;padding:0;max-height:min(320px,45vh)}
.combo__search input::-webkit-search-cancel-button{display:none}
.combo__opt{display:flex;align-items:center;gap:8px;min-height:var(--touch);padding:6px 10px;border-radius:calc(var(--r-control) * .6);cursor:pointer}
.combo__opt.active{background:color-mix(in srgb,var(--ink) 7%,transparent)}
.combo__opt.on{color:var(--tint-ink)}
.combo__opt.on small{color:inherit;opacity:.8}
.combo__none{padding:10px;font-size:var(--fs-footnote);color:var(--ink-muted)}
</style>
