<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BDisclosure, BInfo, t } from '@bitten/ui';
import { nextTick, reactive, watch } from 'vue';
import { inputName } from '../lib/options';
import type { Section } from '../lib/workflowSections';
import NodeFields from './NodeFields.vue';

/**
 * WF-002 이번 실행 값: 그래프 지도와 같은 단위(주요 값 → ComfyUI 묶음 → 노드)로 나눈다.
 * follow면 focus(지도에서 고른 노드)가 바뀔 때 그 노드 칸을 펼쳐 데려간다(넓은 화면. 좁은 화면은 노드 시트가 맡는다).
 * 칸에 들어가거나 올리면 hover로 지도에 알린다(이벤트 위임: data-values-node 하나로).
 */
const props = defineProps<{
  sections: Section[];
  titles: ReadonlyMap<string, string>;
  /** 노드 id → 한 줄 설명(용어집). */
  descs?: ReadonlyMap<string, string>;
  follow: boolean;
}>();
const values = defineModel<Record<string, unknown>>({ required: true });
const focus = defineModel<string>('focus', { default: '' });
const hover = defineModel<string>('hover', { default: '' });

/** 주요 값만 펼쳐 두고 나머지 묶음은 접는다(한 층 4±1, ADR-0003). */
const open = reactive(new Set<string>(['key']));
/** 지도에서 노드를 골라 대신 펼친 묶음(하나). 다른 노드로 가면 접어 목록이 쌓이지 않게 한다. 사람이 직접 누른 묶음은 건드리지 않는다. */
let followed = '';
const toggle = (k: string) => {
  if (k === followed) followed = '';
  if (open.has(k)) open.delete(k);
  else open.add(k);
};

watch(focus, async (id) => {
  if (!id || !props.follow) return;
  const s = props.sections.find((x) => x.nodes.some((n) => n.id === id || n.options.some((o) => o.node === id)));
  if (s && s.key !== followed) {
    if (followed) open.delete(followed);
    followed = open.has(s.key) ? '' : s.key;
    open.add(s.key);
  }
  await nextTick();
  const el = document.querySelector<HTMLElement>(`.values [data-values-node="${CSS.escape(id)}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  el?.querySelector<HTMLElement>('input,textarea,button')?.focus({ preventScroll: true });
});
/** 주요 값 이름: '입력 · 노드 제목'(둘이 같으면 하나만, 이미지는 노드 제목만). */
function keyLabel(o: WorkflowOptionDto) {
  const name = inputName(o.input);
  const node = props.titles.get(o.node) ?? o.type;
  if (o.kind === 'image') return node;
  return name === node ? name : `${name} · ${node}`;
}
const plainLabel = (o: WorkflowOptionDto) => inputName(o.input);
const nodeAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-values-node]')?.dataset.valuesNode ?? '';
const enter = (e: Event) => (hover.value = nodeAt(e));
const leave = () => (hover.value = '');
</script>
<template>
  <div class="values" @pointerover="enter" @pointerleave="leave" @focusin="enter" @focusout="leave">
    <BDisclosure v-for="s in sections" :key="s.key" :open="open.has(s.key)" :title="s.title" :color="s.color"
      :count="s.nodes.reduce((n, x) => n + x.options.length, 0)" @update:open="toggle(s.key)">
      <NodeFields v-if="s.key === 'key'" v-model="values" :options="s.nodes[0]?.options ?? []" :label-of="keyLabel" :focus="focus" />
      <template v-else>
        <div v-for="n in s.nodes" :key="n.id" class="node" :class="{ on: focus === n.id }" :data-values-node="n.id">
          <p class="node__title"><b>{{ n.title }}</b><BInfo v-if="descs?.get(n.id)" :text="descs.get(n.id) ?? ''" :label="t('workflow.node.about', { name: n.title })" /></p>
          <NodeFields v-model="values" :options="n.options" :label-of="plainLabel" />
        </div>
      </template>
    </BDisclosure>
  </div>
</template>
<style scoped>
.values{display:grid;grid-template-columns:minmax(0,1fr);gap:4px}
.node{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;padding:8px 10px;border-radius:var(--r-control);transition:background var(--dur-fast)}
.node.on{background:color-mix(in srgb,var(--tint) 12%,transparent)}
.node__title{display:flex;align-items:center;gap:4px;min-height:24px;margin:0}
.node__title small{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>