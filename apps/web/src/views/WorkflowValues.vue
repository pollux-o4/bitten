<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BDisclosure } from '@bitten/ui';
import { nextTick, reactive, watch } from 'vue';
import { inputName } from '../lib/options';
import type { Section } from '../lib/workflowSections';
import OptionField from './OptionField.vue';

/**
 * WF-002 이번 실행 값: 그래프 지도와 같은 단위(주요 값 → ComfyUI 묶음 → 노드)로 나눈다.
 * focus(지도에서 고른 노드)가 바뀌면 그 노드 칸을 펼쳐 보여 주고, 칸에 들어가거나 올리면 hover로 지도에 알린다.
 */
const props = defineProps<{ sections: Section[]; titles: ReadonlyMap<string, string> }>();
const values = defineModel<Record<string, unknown>>({ required: true });
const focus = defineModel<string>('focus', { default: '' });
const hover = defineModel<string>('hover', { default: '' });

/** 주요 값만 펼쳐 두고 나머지 묶음은 접는다(한 층 4±1, ADR-0003). */
const open = reactive(new Set<string>(['key']));
const toggle = (k: string) => (open.has(k) ? open.delete(k) : open.add(k));

watch(focus, async (id) => {
  if (!id) return;
  const s = props.sections.find((x) => x.nodes.some((n) => n.id === id));
  if (s) open.add(s.key);
  await nextTick();
  const el = document.querySelector<HTMLElement>(`[data-values-node="${CSS.escape(id)}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el?.querySelector<HTMLElement>('input,textarea,button')?.focus({ preventScroll: true });
});
/** 주요 값 이름: '입력 · 노드 제목'(둘이 같으면 하나만). */
function keyLabel(o: WorkflowOptionDto) {
  const name = inputName(o.input);
  const node = props.titles.get(o.node) ?? o.type;
  return name === node ? name : `${name} · ${node}`;
}
const enter = (id: string) => (hover.value = id);
const leave = () => (hover.value = '');
</script>
<template>
  <div class="values">
    <BDisclosure v-for="s in sections" :key="s.key" :open="open.has(s.key)" :title="s.title" :color="s.color"
      :count="s.nodes.reduce((n, x) => n + x.options.length, 0)" @update:open="toggle(s.key)">
      <template v-if="s.key === 'key'">
        <div v-for="o in s.nodes[0]?.options" :key="o.key" class="node" :class="{ on: focus === o.node }"
          :data-values-node="o.node" @pointerenter="enter(o.node)" @pointerleave="leave" @focusin="enter(o.node)" @focusout="leave">
          <OptionField v-model="values[o.key]" :option="o" :label="keyLabel(o)" />
        </div>
      </template>
      <template v-else>
        <div v-for="n in s.nodes" :key="n.id" class="node" :class="{ on: focus === n.id }"
          :data-values-node="n.id" @pointerenter="enter(n.id)" @pointerleave="leave" @focusin="enter(n.id)" @focusout="leave">
          <p class="node__title"><b>{{ n.title }}</b><small>#{{ n.id }}</small></p>
          <OptionField v-for="o in n.options" :key="o.key" v-model="values[o.key]" :option="o" :label="inputName(o.input)" />
        </div>
      </template>
    </BDisclosure>
  </div>
</template>
<style scoped>
.values{display:grid;gap:6px}
.node{display:grid;gap:10px;padding:8px 10px;border-radius:var(--r-control);transition:background var(--dur-fast)}
.node.on{background:color-mix(in srgb,var(--tint) 12%,transparent)}
.node__title{display:flex;align-items:baseline;gap:6px;margin:0}
.node__title small{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>
