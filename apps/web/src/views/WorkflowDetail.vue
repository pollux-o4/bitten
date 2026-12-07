<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BBentoGrid, BIcon, BPressButton, BTile } from '@bitten/ui';
import { computed, nextTick, ref, toRef, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { useLayoutDraft } from '../lib/layoutDraft';
import { useMedia } from '../lib/media';
import { changedValues, initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import { workflowKind } from '../lib/workflowKind';
import { editableNodes, mapRows } from '../lib/workflowLibrary';
import { nodeOrder, sectionsOf } from '../lib/workflowSections';
import NodeSheet from './NodeSheet.vue';
import WorkflowFileTile from './WorkflowFileTile.vue';
import WorkflowGraph from './WorkflowGraph.vue';
import WorkflowMap from './WorkflowMap.vue';
import WorkflowValues from './WorkflowValues.vue';

/**
 * WF-002 상세: 그래프 지도 · 이번 실행 값 · 파일. 배선과 저장 값은 ComfyUI 편집기에서, 여기서는 이번 실행 값만 바꾼다.
 * 지도에서 노드를 고르면(focus) 넓은 화면은 옆의 값 목록이 그 노드로 가고(지도는 고정), 좁은 화면은 노드 시트가 뜬다.
 * WF-003 배치 편집: 끌어 옮기기·자동 정리를 초안에 모았다가 저장하면 ComfyUI 파일의 위치만 바꾼다(원본은 .bak).
 * 편집 단축키: ⌘/Ctrl+Z 되돌리기 · ⇧⌘Z/Ctrl+Y 다시 · 화살표 1px(Shift 10px) 고른 노드 옮기기 · Esc 끝내기.
 */
const props = defineProps<{ workflow: WorkflowDetailDto }>();
const emit = defineEmits<{ back: []; opened: [id: string]; removed: [name: string]; promoted: [customId: string] }>();
const bitten = useBitten();
const busy = useBusy<'run' | 'arrange' | 'save'>();

const values = ref<Record<string, unknown>>({});
const focus = ref('');
const hover = ref('');
// 같은 워크플로를 다시 받아도(배치 저장 뒤) 옵션이 같으면 이번 실행 값은 지킨다.
watch(
  () => `${props.workflow.id}|${props.workflow.options.map((o) => o.key).join()}`,
  () => {
    values.value = initialValues(props.workflow.options);
    focus.value = '';
  },
  { immediate: true },
);

const editing = ref(false);
const draft = useLayoutDraft(toRef(() => props.workflow.layout));
const fitTick = ref(0);
const saveFailed = ref(false);
async function arrange() {
  const p = await busy.during('arrange', () => bitten.arrangeWorkflow(props.workflow.id));
  if (!p) return;
  draft.replace(p);
  fitTick.value++;
}
async function save() {
  saveFailed.value = false;
  const d = await busy.during('save', () =>
    bitten.saveLayout(props.workflow.id, { modified: props.workflow.modified, placement: draft.placement() }),
  );
  if (d) editing.value = false;
  else saveFailed.value = true;
}
async function reopen() {
  saveFailed.value = false;
  await bitten.reloadWorkflow(props.workflow.id);
}
function stopEditing() {
  draft.discard();
  editing.value = false;
  saveFailed.value = false;
}
/** 편집 단축키(지도·도구 막대 안에서). */
function editKey(e: KeyboardEvent) {
  if (!editing.value) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === 'z') (e.shiftKey ? draft.redo : draft.undo)();
  else if (mod && k === 'y') draft.redo();
  else if (e.key === 'Escape') stopEditing();
  else if (!mod && e.key.startsWith('Arrow') && focus.value) {
    const n = draft.layout.value?.nodes.find((x) => x.id === focus.value);
    if (!n) return;
    const d = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
    const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
    if (!e.repeat) draft.begin();
    draft.move({ nodes: [[n.id, n.x + dx, n.y + dy]] });
  } else return;
  e.preventDefault();
}
const wide = useMedia('(min-width: 1024px)');
const editable = computed(() => editableNodes(props.workflow.options));
const rows = computed(() =>
  props.workflow.layout ? mapRows(props.workflow.layout, props.workflow.options, values.value) : new Map(),
);
/** 값 칸 배치(옵션·배치가 바뀔 때만 다시 계산). 지도의 노드 고르기 ↔ 값 칸 강조는 focus·hover 둘로 잇는다. */
const sections = computed(() => sectionsOf(props.workflow.options, props.workflow.layout));
const titles = computed(() => new Map(props.workflow.layout?.nodes.map((n) => [n.id, n.title])));
/** 같은 노드를 다시 눌러도 다시 데려가도록 한 번 비운다. */
async function select(id: string) {
  focus.value = '';
  await nextTick();
  focus.value = id;
}
/** 노드 시트: 고른 노드의 옵션과 값 목록 순서 안의 위치. */
const order = computed(() => nodeOrder(sections.value));
const sheet = computed(() => {
  const id = focus.value;
  if (wide.value || editing.value || !id || !editable.value.has(id)) return undefined;
  return {
    id,
    title: titles.value.get(id) ?? props.workflow.options.find((o) => o.node === id)?.type ?? id,
    options: props.workflow.options.filter((o) => o.node === id),
    index: order.value.indexOf(id),
  };
});
function step(delta: 1 | -1) {
  const n = order.value.length;
  const at = order.value.indexOf(focus.value);
  focus.value = order.value[(at + delta + n) % n] ?? '';
}

const run = () =>
  busy.during('run', () =>
    bitten.runWorkflow(props.workflow.id, { values: changedValues(values.value, props.workflow.options) }),
  );
async function promote() {
  const c = await bitten.createCustom({ workflow: props.workflow.id, name: props.workflow.name });
  if (c) emit('promoted', c.id);
}
</script>
<template>
  <section>
    <header class="head">
      <BPressButton shape="round" label="목록으로" @click="emit('back')"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <div class="title">
        <h1>{{ workflow.name }}</h1>
        <p class="b-meta">{{ workflowKind(workflow.name).label }} · {{ workflow.engine.toUpperCase() }} · workflows/{{ workflow.path }}</p>
      </div>
    </header>

    <BBentoGrid :columns="wide ? 5 : 4">
      <BTile :span="wide ? 3 : 4" label="그래프" :class="{ pinned: wide }" @keydown="editKey">
        <div v-if="draft.layout.value" class="edit-bar" role="toolbar" aria-label="배치 편집">
          <template v-if="editing">
            <BPressButton variant="secondary" :loading="busy.is('arrange')" @click="arrange"><BIcon name="sparkles" :size="16" />자동 정리</BPressButton>
            <BPressButton shape="round" label="되돌리기 (⌘Z)" :disabled="!draft.canUndo.value" @click="draft.undo"><BIcon name="redo" :size="16" class="flip" /></BPressButton>
            <BPressButton shape="round" label="다시 하기 (⇧⌘Z)" :disabled="!draft.canRedo.value" @click="draft.redo"><BIcon name="redo" :size="16" /></BPressButton>
            <span class="spacer" />
            <BPressButton variant="secondary" @click="stopEditing">취소</BPressButton>
            <BPressButton variant="primary" :disabled="!draft.dirty.value" :loading="busy.is('save')" @click="save"><BIcon name="check" :size="16" />ComfyUI 파일에 저장</BPressButton>
          </template>
          <BPressButton v-else variant="secondary" @click="editing = true"><BIcon name="edit" :size="16" />배치 편집</BPressButton>
        </div>
        <p v-if="saveFailed" class="b-err" role="alert">
          <BIcon name="alert" :size="16" />저장하지 못했어요: {{ bitten.state.error }}. 그 사이 ComfyUI에서 저장했다면 다시 열어 주세요.
          <BPressButton variant="secondary" @click="reopen">다시 열기</BPressButton>
        </p>
        <WorkflowMap v-if="draft.layout.value" :layout="draft.layout.value" :rows="rows" :editable="editable" :fill="wide" :focus="focus" :hover="hover"
          :editing="editing" :fit-tick="fitTick" @select="select" @movestart="draft.begin" @move="draft.move" />
        <WorkflowGraph v-else :groups="workflow.groups" />
        <p v-if="editing" class="b-meta">위치와 묶음 상자만 바뀌어요(배선·값은 그대로). 저장 전 원본은 같은 폴더에 .bak으로 남아요. ComfyUI에 이 워크플로가 열려 있으면 저장 뒤 다시 불러오세요.</p>
        <p v-else class="b-meta">ComfyUI 편집기와 같은 배치예요. 배선은 ComfyUI에서 고치면 여기에 바로 반영돼요.</p>
      </BTile>
      <BTile :span="wide ? 2 : 4" label="이번 실행 값">
        <p v-if="workflow.blocked" class="b-err" role="alert">
          <BIcon name="alert" :size="16" />이 엔진에서는 실행할 수 없어요: {{ workflow.blocked }}. ComfyUI에서 노드를 설치하거나 고친 뒤 다시 열어 주세요.
        </p>
        <form v-else class="b-form" @submit.prevent="run">
          <p v-if="workflow.notes.length" class="b-meta" role="note">
            <BIcon name="alert" :size="16" />ComfyUI 확장 값 {{ workflow.notes.length }}개는 여기서 실행할 때 빠져요: {{ workflow.notes.join(' · ') }}
          </p>
          <WorkflowValues v-model="values" v-model:focus="focus" v-model:hover="hover" :sections="sections" :titles="titles" :follow="wide" />
          <div class="b-row">
            <BPressButton variant="secondary" type="button" @click="promote">커스텀으로</BPressButton>
            <BPressButton variant="primary" type="submit" class="b-go" :loading="busy.is('run')">실행</BPressButton>
          </div>
          <p v-if="bitten.state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ bitten.state.error }}</p>
        </form>
      </BTile>
    </BBentoGrid>
    <BBentoGrid class="files">
      <WorkflowFileTile :workflow="workflow" @opened="emit('opened', $event)" @removed="emit('removed', $event)" />
    </BBentoGrid>
    <NodeSheet v-if="sheet" v-model="values" v-bind="sheet" :total="order.length" @step="step" @close="focus = ''" />
  </section>
</template>
<style scoped>
.head{display:flex;align-items:center;gap:10px}
.title{flex:1;min-width:0}
.title h1{margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.title .b-meta{margin:2px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.back{transform:rotate(180deg)}
/* 넓은 화면: 지도는 값 목록을 내리는 동안 제자리에 머문다. */
.pinned{position:sticky;top:12px;align-self:start}
.files{margin-top:var(--gap-tile)}
.edit-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px}
.edit-bar .spacer{flex:1}
.flip{transform:scaleX(-1)}
</style>
