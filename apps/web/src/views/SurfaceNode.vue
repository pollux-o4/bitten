<script setup lang="ts">
// WF-004 · ADR-0033: 확장이 띄운 층의 요소 하나. 구조·글·입력 상태는 엔진 화면 그대로, 모양은 bitten 부품.
import type { SurfaceNodeDto } from '@bitten/contracts';
import { BCombo, BPressButton, BToggle, BWell } from '@bitten/ui';
import { computed } from 'vue';
import { boxTag, surfaceKind, wordsOf } from '../lib/surfaceKind';

defineOptions({ name: 'SurfaceNode' });
const props = defineProps<{ node: SurfaceNodeDto; busy: boolean }>();
const emit = defineEmits<{ touch: [event: { id: number; type: 'click' | 'input'; value?: string | boolean }] }>();

const a = computed(() => props.node.attrs ?? {});
const str = (k: string) => (typeof a.value[k] === 'string' ? (a.value[k] as string) : undefined);
const kind = computed(() => surfaceKind(props.node));
/** 글자 없는 단추(아이콘)·이름 없는 칸은 aria-label·title·placeholder·name으로 이름을 잇는다. */
const label = computed(() => str('aria-label') ?? str('title') ?? str('placeholder') ?? str('name') ?? '');
const words = computed(() => wordsOf(props.node));
const caption = computed(() => (props.node.tag === 'input' ? str('value') : words.value) || label.value || '…');
/** 빈 안내 글은 넘기지 않는다(exactOptionalPropertyTypes). */
const hint = computed(() => (str('placeholder') ? { placeholder: str('placeholder') as string } : {}));
const off = computed(() => props.busy || a.value.disabled === true);

const id = props.node.id;
const input = (value: string | boolean) => emit('touch', { id, type: 'input', value });
const text = computed({ get: () => str('value') ?? '', set: input });
const checked = computed({ get: () => a.value.checked === true, set: input });
/** 고르기는 보이는 이름으로 고르고 엔진에는 값으로 보낸다. */
const options = computed(() => props.node.options ?? []);
const picked = computed({
  get: () => options.value.find((o) => o.selected)?.label ?? '',
  set: (name: string) => input(options.value.find((o) => o.label === name)?.value ?? name),
});
</script>
<template>
  <template v-if="kind === 'skip'" />
  <BPressButton v-else-if="kind === 'button'" variant="secondary" :disabled="off"  v-bind="words ? {} : { label }" @click="emit('touch', { id, type: 'click' })">{{ caption }}</BPressButton>
  <span v-else-if="kind === 'check'" class="s-check"><BToggle v-model="checked" :label="label" :disabled="off" /></span>
  <BWell v-else-if="kind === 'field' || kind === 'textarea'" v-model="text" :label="label" v-bind="hint" :rows="kind === 'textarea' ? Number(str('rows') ?? 3) : 1" :secret="str('type') === 'password'" />
  <BCombo v-else-if="kind === 'select'" v-model="picked" :label="label" :options="options.map((o) => o.label)" />
  <img v-else-if="kind === 'img'" class="s-img" :src="str('src')" :alt="str('alt') ?? ''" />
  <component :is="boxTag(node.tag)" v-else :class="['s-box', { 's-row': node.row }]" :role="str('role') === 'alert' ? 'alert' : undefined">
    <template v-for="(k, i) in node.kids ?? []" :key="i"><template v-if="typeof k === 'string'">{{ k }}</template><SurfaceNode v-else :node="k" :busy="busy" @touch="emit('touch', $event)" /></template>
  </component>
</template>
<style scoped>
.s-box{min-width:0;overflow-wrap:anywhere}
div.s-box:not(.s-row),fieldset.s-box,label.s-box{display:grid;gap:8px;align-content:start}
.s-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
h1.s-box,h2.s-box,h3.s-box{margin:0;font-size:var(--fs-title);font-weight:700;letter-spacing:-.01em}
h4.s-box,h5.s-box,h6.s-box,legend.s-box{margin:0;font-weight:600}
p.s-box{margin:0;line-height:1.5}
small.s-box,label.s-box{color:var(--ink-muted);font-size:var(--fs-footnote)}
pre.s-box,code.s-box{font-family:var(--font-mono);font-size:var(--fs-caption);white-space:pre-wrap}
pre.s-box{margin:0;padding:10px;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 6%,transparent)}
fieldset.s-box{margin:0;padding:10px;border:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:var(--r-control)}
ul.s-box,ol.s-box{margin:0;padding-left:18px}
table.s-box{border-collapse:collapse;width:100%;font-size:var(--fs-footnote)}
th.s-box,td.s-box{padding:6px 8px;border-bottom:1px solid color-mix(in srgb,var(--ink) 12%,transparent);text-align:left}
.s-check{display:inline-flex}
.s-img{max-width:100%;border-radius:var(--r-control)}
</style>
