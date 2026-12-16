<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { splitPath, wordFilter } from './path';

/** 노드 캔버스 칸 위 인라인 입력(WF-003). 키는 캔버스 단축키로 새지 않게 막는다. */
const props = defineProps<{
  label: string;
  kind: 'line' | 'area' | 'pick';
  scale: number;
  name?: string;
  options?: readonly string[];
  current?: string;
  numeric?: boolean;
  colors: { bg: string; ink: string; dim: string };
}>();
const text = defineModel<string>({ required: true });
const emit = defineEmits<{ choose: [value: string]; done: [] }>();

const field = ref<HTMLInputElement | HTMLTextAreaElement>();
const list = ref<HTMLUListElement>();
const items = computed(() => (props.options ?? []).map((value) => ({ value, ...splitPath(value) })));
const filter = computed(() => wordFilter(items.value, (o) => o.value));
const shown = computed(() => (props.kind === 'pick' ? filter.value(text.value) : []));
const active = ref(Math.max(0, (props.options ?? []).indexOf(props.current ?? '')));
const id = `cell-${Math.random().toString(36).slice(2, 8)}`;

function type(raw: string) {
  text.value = raw;
  active.value = 0;
}
function scrollActive() {
  list.value?.children[active.value]?.scrollIntoView({ block: 'nearest' });
}
function pickKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const n = shown.value.length;
    if (n) active.value = (active.value + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    scrollActive();
    return true;
  }
  if (e.key !== 'Enter') return false;
  const v = shown.value[active.value];
  if (v) emit('choose', v.value);
  else emit('done');
  return true;
}
function key(e: KeyboardEvent) {
  e.stopPropagation();
  if (props.kind === 'pick' && pickKey(e)) return e.preventDefault();
  const end = e.key === 'Enter' && (e.metaKey || e.ctrlKey || (props.kind !== 'area' && !e.shiftKey));
  if (e.key === 'Escape' || end) {
    e.preventDefault();
    emit('done');
  }
}
onMounted(async () => {
  await nextTick();
  field.value?.focus({ preventScroll: true });
  if (props.kind !== 'area') field.value?.select();
  scrollActive();
});
const px = (n: number) => `${n * props.scale}px`;
const currentName = computed(() => splitPath(props.current ?? '').name);
</script>
<template>
  <div class="cell" data-theme="dark" :style="{ '--u': String(scale), '--cell-bg': colors.bg, '--cell-ink': colors.ink, '--cell-dim': colors.dim }" @keydown="key">
    <template v-if="kind === 'area'">
      <textarea ref="field" class="box area" :aria-label="label" :value="text" spellcheck="false"
        :style="{ fontSize: px(11), padding: `${px(22)} ${px(8)} ${px(6)}`, lineHeight: px(16) }" @input="type(($event.target as HTMLTextAreaElement).value)" />
      <span class="name" :style="{ fontSize: px(11), left: px(8), top: px(7) }">{{ name }}</span>
    </template>
    <input v-else ref="field" class="box" :aria-label="label" :value="text" :placeholder="kind === 'pick' ? currentName : undefined"
      :inputmode="numeric ? 'decimal' : undefined" :role="kind === 'pick' ? 'combobox' : undefined" :aria-expanded="kind === 'pick' ? true : undefined"
      :aria-controls="kind === 'pick' ? `${id}-list` : undefined" :aria-activedescendant="shown.length ? `${id}-${active}` : undefined" spellcheck="false" autocomplete="off"
      :style="{ fontSize: px(12), padding: `0 ${px(8)}` }" @input="type(($event.target as HTMLInputElement).value)" />
    <ul v-if="kind === 'pick'" :id="`${id}-list`" ref="list" class="menu b-scroll-y" role="listbox" :aria-label="label">
      <li v-for="(o, i) in shown" :id="`${id}-${i}`" :key="o.value" role="option" :aria-selected="i === active" :class="{ on: o.value === current }"
        @pointerenter="active = i" @click="emit('choose', o.value)">
        <span>{{ o.name }}</span><small v-if="o.dir">{{ o.dir }}</small>
      </li>
    </ul>
  </div>
</template>
<style scoped>
.cell{position:relative;width:100%;height:100%}
.box{box-sizing:border-box;display:block;width:100%;height:100%;margin:0;border:0;border-radius:calc(var(--u) * 5px);background:var(--cell-bg);color:var(--cell-ink);
  font-family:var(--font-sans);outline:calc(var(--u) * 1.5px) solid var(--tint);outline-offset:0;caret-color:var(--tint);font-variant-numeric:tabular-nums}
.box::placeholder{color:var(--cell-dim)}
.area{resize:none;font-family:var(--font-mono, ui-monospace, monospace)}
.name{position:absolute;color:var(--cell-dim);font-family:var(--font-sans);pointer-events:none;line-height:1}
.menu{position:absolute;left:0;top:calc(100% + 4px);min-width:100%;max-width:min(420px,90vw);max-height:min(320px,50vh);margin:0;padding:4px;list-style:none;
  background:var(--cell-bg);border:1px solid color-mix(in srgb,var(--cell-ink) 14%,transparent);border-radius:var(--r-control);box-shadow:var(--raise)}
.menu li{display:flex;align-items:baseline;gap:8px;padding:6px 8px;border-radius:var(--r-control);color:var(--cell-ink);font-size:var(--fs-footnote);cursor:pointer;white-space:nowrap}
.menu li small{color:var(--cell-dim);font-size:var(--fs-caption);overflow:hidden;text-overflow:ellipsis}
.menu li[aria-selected="true"]{background:color-mix(in srgb,var(--cell-ink) 9%,transparent)}
.menu li.on{color:var(--tint-ink)}
</style>
