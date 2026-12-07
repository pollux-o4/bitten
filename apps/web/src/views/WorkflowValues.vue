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
/** 주요 값 이름: '입력 · 노드 제목'(둘이 같으면 하나만, 이미지는 노드 제목만). */
function keyLabel(o: WorkflowOptionDto) {
  const name = inputName(o.input);
  const node = props.titles.get(o.node) ?? o.type;
  if (o.kind === 'image') return node; // '원본 이미지'처럼 노드 제목이 곧 이름
  return name === node ? name : `${name} · ${node}`;
}
/** 이미지는 썸네일 줄(thumbs), 나머지는 칸 격자(fields)로 나눈다. 빈 쪽은 그리지 않는다. */
function partsOf(options: readonly WorkflowOptionDto[]) {
  const thumbs = options.filter((o) => o.kind === 'image');
  const fields = options.filter((o) => o.kind !== 'image');
  return [
    { kind: 'thumbs', options: thumbs },
    { kind: 'fields', options: fields },
  ].filter((p) => p.options.length);
}
/** 한 줄을 다 쓰는 값: 자유 글(프롬프트·sigmas 등)과 긴 이름의 고르기(모델 파일 등, 이름이 잘리면 구분이 안 된다). */
const LONG = 24;
const isWide = (o: WorkflowOptionDto) => (o.choices?.length ? String(o.value ?? '').length > LONG : o.kind === 'text');
const enter = (id: string) => (hover.value = id);
const leave = () => (hover.value = '');
</script>
<template>
  <div class="values">
    <BDisclosure v-for="s in sections" :key="s.key" :open="open.has(s.key)" :title="s.title" :color="s.color"
      :count="s.nodes.reduce((n, x) => n + x.options.length, 0)" @update:open="toggle(s.key)">
      <template v-if="s.key === 'key'">
        <div v-for="part in partsOf(s.nodes[0]?.options ?? [])" :key="part.kind" :class="part.kind">
          <div v-for="o in part.options" :key="o.key" class="cell" :class="{ wide: isWide(o), on: focus === o.node }"
            :data-values-node="o.node" @pointerenter="enter(o.node)" @pointerleave="leave" @focusin="enter(o.node)" @focusout="leave">
            <OptionField v-model="values[o.key]" :option="o" :label="keyLabel(o)" />
          </div>
        </div>
      </template>
      <template v-else>
        <div v-for="n in s.nodes" :key="n.id" class="node" :class="{ on: focus === n.id }"
          :data-values-node="n.id" @pointerenter="enter(n.id)" @pointerleave="leave" @focusin="enter(n.id)" @focusout="leave">
          <p class="node__title"><b>{{ n.title }}</b><small>#{{ n.id }}</small></p>
          <div v-for="part in partsOf(n.options)" :key="part.kind" :class="part.kind">
            <div v-for="o in part.options" :key="o.key" class="cell" :class="{ wide: isWide(o) }">
              <OptionField v-model="values[o.key]" :option="o" :label="inputName(o.input)" />
            </div>
          </div>
        </div>
      </template>
    </BDisclosure>
  </div>
</template>
<style scoped>
.values{display:grid;gap:4px}
.node{display:grid;gap:10px;padding:8px 10px;border-radius:var(--r-control);transition:background var(--dur-fast)}
.node.on,.cell.on{background:color-mix(in srgb,var(--tint) 12%,transparent)}
.node__title{display:flex;align-items:baseline;gap:6px;margin:0}
.node__title small{font-size:var(--fs-caption);color:var(--ink-muted)}
/* 짧은 값은 나란히: 칸 최소 너비 240px(모델 파일 이름이 읽히는 폭), 좁은 화면에선 한 줄. */
.fields{display:grid;gap:12px 14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))}
/* 이미지는 썸네일 줄(3:4, 너비 96~148px, 폰에서도 2장 나란히). 큰 미리보기는 고른 뒤 결과에서 본다. */
.thumbs{display:flex;flex-wrap:wrap;gap:12px}
.thumbs>.cell{flex:1 1 96px;max-width:148px}
.cell{min-width:0;border-radius:var(--r-control);transition:background var(--dur-fast)}
.cell.wide{grid-column:1/-1}
</style>
