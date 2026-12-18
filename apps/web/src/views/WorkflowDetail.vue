<script setup lang="ts">
import type { RunnableDto, WorkflowDetailDto } from '@bitten/contracts';
import { BConfirm, BIcon, BPressButton, t } from '@bitten/ui';
import { type ComponentPublicInstance, computed, nextTick, ref, toRef, watch } from 'vue';
import { api } from '../lib/api';
import { useCanvasLayout } from '../lib/canvasLayout';
import { useReturn } from '../lib/comfySync';
import { useExtensionActions } from '../lib/extensionActions';
import { useLayoutEditor } from '../lib/layoutEditor';
import { nodeIndex } from '../lib/nodeIndex';
import { useNodeSelection } from '../lib/nodeSelection';
import { defaultValues, initialValues, optionLabel } from '../lib/options';
import { type RunTurn, runHistory, turnNote } from '../lib/runHistory';
import { useWorkflowRun } from '../lib/runJob';
import { useRunValues } from '../lib/runValues';
import { useBitten } from '../lib/store';
import { useSubgraphNav } from '../lib/subgraphNav';
import { notify } from '../lib/toast';
import { workflowKind } from '../lib/workflowKind';
import { mapRows } from '../lib/workflowLibrary';
import { workflowNotes } from '../lib/workflowNotes';
import { nodeOrder, sectionsOf } from '../lib/workflowSections';
import MapEditBar from './MapEditBar.vue';
import MapInlineEdit from './MapInlineEdit.vue';
import SurfaceSheet from './SurfaceSheet.vue';
import WorkflowFileSheet from './WorkflowFileSheet.vue';
import WorkflowGraph from './WorkflowGraph.vue';
import WorkflowHistory from './WorkflowHistory.vue';
import WorkflowInspector from './WorkflowInspector.vue';
import WorkflowMap from './WorkflowMap.vue';
import WorkflowRunStatus from './WorkflowRunStatus.vue';

const props = defineProps<{ workflow: WorkflowDetailDto }>();
const emit = defineEmits<{
  back: [];
  opened: [id: string];
  removed: [];
  promoted: [customId: string];
  open: [asset: string];
}>();
const bitten = useBitten();
const filing = ref<HTMLElement>();

const folded = ref(false);
function blank() {
  focus.value = '';
  folded.value = true;
}
const { values, view, changes, adopt } = useRunValues(
  toRef(() => props.workflow),
  bitten.workflowOptions,
  () => (focus.value = ''),
);
const actions = useExtensionActions({ id: () => props.workflow.id, changes: () => changes(), adopt });

const index = computed(() => nodeIndex(view.value));
const titles = computed(() => new Map([...index.value].map(([id, e]) => [id, e.label])));
const descs = computed(() => new Map([...index.value].flatMap(([id, e]) => (e.desc ? [[id, e.desc] as const] : []))));
const sections = computed(() => sectionsOf(view.value.options, props.workflow.layout, titles.value));
const order = computed(() => nodeOrder(sections.value));
const { focus, hover, editable, node, select, step, firstOf } = useNodeSelection(index, order);

const subs = computed(() => props.workflow.layout?.subgraphs ?? {});
const nav = useSubgraphNav(subs);
const { inside, here, dir, crumbs, goTo } = nav;
const editor = useLayoutEditor(
  toRef(() => props.workflow),
  focus,
  {
    arrange: bitten.arrangeWorkflow,
    save: bitten.saveLayout,
    reload: bitten.reloadWorkflow,
  },
  () => defaultValues(changes(), view.value.options),
  here,
);
const { draft, editing } = editor;
// 편집 중에는 초안을 지키고 저장 시 409로 알린다
useReturn(async () => {
  await bitten.loadLibrary();
  const { id, modified } = props.workflow;
  const file = bitten.state.workflows.find((w) => w.id === id);
  if (file && file.modified !== modified && !editing.value) await bitten.reloadWorkflow(id);
});
const leaving = ref(false);
function back() {
  if (editor.pending()) leaving.value = true;
  else emit('back');
}
const where = ref<HTMLElement>();
const gauge = ref<HTMLElement>();
const graphEl = ref<HTMLElement>();
const inspector = ref<ComponentPublicInstance>();
const { wide, keepDock, inset, floor, whereStyle, panelStyle } = useCanvasLayout(
  {
    where,
    gauge,
    graph: graphEl,
    sheet: () => inspector.value?.$el as Element | undefined,
  },
  editing,
);
const notes = computed(() => workflowNotes(props.workflow.layout));

const shown = draft.view;
const rows = computed(() => (shown.value ? mapRows(shown.value, view.value.options, values.value) : new Map()));
watch(focus, (id) => id && nav.reveal(id));
const start = computed(() => firstOf(shown.value?.nodes.map((n) => n.id) ?? []));

const cell = ref<{ key: string; el: SVGGElement }>();
const cellOption = computed(() => view.value.options.find((o) => o.key === cell.value?.key));
function editCell(key: string, el: SVGGElement) {
  const o = view.value.options.find((x) => x.key === key);
  // 이미지는 기본값 대상 아님(WF-003)
  if (!o || o.kind === 'image') {
    const id = el.closest<SVGElement>('[data-node]')?.dataset.node;
    if (id) select(id);
    return;
  }
  if (o.kind === 'boolean' && !o.choices?.length) {
    values.value = { ...values.value, [key]: values.value[key] !== true };
    cell.value = undefined;
  } else cell.value = { key, el };
}
const cellValue = computed({
  get: () => (cell.value ? values.value[cell.value.key] : undefined),
  set: (v: unknown) => {
    if (cell.value) values.value = { ...values.value, [cell.value.key]: v };
  },
});
watch(editing, (on) => {
  if (!on) cell.value = undefined;
});
watch(cell, (c, prev) => {
  prev?.el.classList.remove('live');
  c?.el.classList.add('live');
});

const breakable = (s: string) => s.replace(/([_\-.])/g, '$1\u200b');

const folderOf = (path: string) => path.split('/').slice(-2, -1)[0] ?? 'workflows';
const { job, engine, running, run, cancel } = useWorkflowRun(() => props.workflow, changes);
const runnable = ref<RunnableDto>();
watch(
  [() => props.workflow.id, () => engine.value, () => bitten.state.offline],
  ([id, eng, offline]) => {
    if (offline) {
      runnable.value = undefined;
      return;
    }
    void api
      .runnable(id, eng)
      .then((r) => {
        runnable.value = r;
      })
      .catch(() => {
        runnable.value = undefined;
      });
  },
  { immediate: true },
);
const turns = computed(() =>
  runHistory(bitten.state.jobs, bitten.state.assets, props.workflow.id).map((turn) => ({
    ...turn,
    note: turnNote(turn.values, view.value.options),
  })),
);
// 맞춤 단추(44 + 여백 16px) 위에서 멈춰 가림 방지
const historyStyle = computed(() => ({
  right: `${inset.value.right + 8}px`,
  left: '8px',
  maxHeight: `calc(100% - ${floor.value + 26}px - var(--touch))`,
}));
function recall(turn: RunTurn) {
  const before = values.value;
  values.value = initialValues(view.value.options, undefined, turn.values);
  focus.value = '';
  folded.value = false;
  notify({
    message: t('workflow.history.applied'),
    undo: async () => {
      values.value = before;
    },
  });
}
const promoting = ref(false);
async function promote() {
  if (promoting.value) return;
  promoting.value = true;
  const c = await bitten.createCustom({ workflow: props.workflow.id, name: props.workflow.name }).finally(() => {
    promoting.value = false;
  });
  if (!c) return;
  notify({
    message: t('workflow.action.promoted', { name: c.name }),
    undo: async () => {
      await bitten.removeCustom(c.id);
    },
  });
  emit('promoted', c.id);
}
</script>
<template>
  <section class="wf" :class="{ wide, 'no-dock': !keepDock }" :data-covers-dock="keepDock ? undefined : ''">
    <header class="head">
      <BPressButton shape="round" :label="t('workflow.detail.back')" @click="back"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <div class="title">
        <h1>{{ breakable(workflow.name) }}</h1>
        <p class="meta" :data-tip="`workflows/${workflow.path}`">{{ workflowKind(workflow.name).label }} · {{ workflow.engine.toUpperCase() }} · {{ folderOf(workflow.path) }}</p>
      </div>
      <BPressButton shape="round" :label="t('workflow.file.manage', { name: workflow.name })" @click="filing = $event.currentTarget"><BIcon name="more" :size="20" /></BPressButton>
    </header>
    <Transition name="v-sheet">
      <WorkflowFileSheet v-if="filing" :anchor="filing" :workflow="workflow" @close="filing = undefined" @opened="emit('opened', $event)" @removed="emit('removed')" />
    </Transition>

    <div class="stage">
      <div ref="graphEl" class="graph" :class="{ canvas: shown }" @keydown="editor.key">
        <Transition :name="dir" mode="out-in">
          <WorkflowMap v-if="shown" :key="here" class="map-fill" :layout="shown" :rows="rows" :editable="editable" :enterable="subs" :labels="titles" :descs="descs" :inset="inset" :floor="floor" :start="start" :focus="focus" :hover="hover"
            :editing="editing" :fit-tick="editor.fitTick.value" @select="select" @blank="blank" @enter="nav.enter" @movestart="draft.begin" @move="draft.move" @widget="editCell" />
        </Transition>
        <MapInlineEdit v-if="editing && cell && cellOption" :key="cell.key" v-model="cellValue" :option="cellOption" :label="optionLabel(cellOption)" :cell="cell.el" @close="cell = undefined" />
        <div ref="where" class="chrome where" :style="whereStyle">
          <nav v-if="here" class="crumbs glass thick" :aria-label="t('workflow.sub.where')">
            <BPressButton shape="round" class="exit" :label="t('workflow.sub.exit')" @click="goTo(inside.length - 1)"><BIcon name="chevron" class="back" :size="18" /></BPressButton>
            <ol>
              <li><BPressButton variant="plain" class="crumb" @click="goTo(0)">{{ t('workflow.sub.root') }}</BPressButton></li>
              <li v-for="(c, i) in crumbs" :key="c.path" :aria-current="i === crumbs.length - 1 ? 'location' : undefined">
                <BPressButton v-if="i < crumbs.length - 1" variant="plain" class="crumb" @click="goTo(i + 1)">{{ c.name }}</BPressButton>
                <span v-else class="crumb now">{{ c.name }}</span>
              </li>
            </ol>
          </nav>
          <MapEditBar v-else-if="draft.layout.value" :editor="editor" :error="bitten.state.error" />
        </div>
        <WorkflowHistory v-if="!editing" :class="shown ? 'chrome history' : 'history-flow'" :style="shown ? historyStyle : undefined" :turns="turns" :progress="job && (job.status === 'queued' || job.status === 'running') ? job.progress : undefined" @apply="recall" @open="emit('open', $event)" />
        <WorkflowGraph v-if="!draft.layout.value" :groups="workflow.groups" />
        <i v-if="wide" ref="gauge" class="dock-gauge" aria-hidden="true" />
      </div>
      <Transition name="v-view">
        <WorkflowInspector v-if="!editing" :edge="!keepDock" ref="inspector" v-model="values" v-model:focus="focus" v-model:hover="hover" v-model:folded="folded" :sections="sections" :titles="titles" :descs="descs" :notes="notes"
          :node="node" :total="order.length" :editor="workflow.editor" :path="workflow.path" :blocked="view.blocked" :skipped="workflow.notes" :running="running" :error="bitten.state.error" :floating="wide" :style="panelStyle"
          :promoting="promoting" :acting="actions.busy.value" :act-error="actions.error.value" :runnable="runnable" @run="run" @promote="promote" @step="step" @close="focus = ''" @act="actions.press">
          <template v-if="job" #status><WorkflowRunStatus :job="job" :engine="engine" @cancel="cancel" @open="emit('open', $event)" /></template>
        </WorkflowInspector>
      </Transition>
    </div>
    <SurfaceSheet :layers="actions.layers.value" :busy="actions.busy.value === 'surface'" @touch="actions.touch" />
    <Transition name="v-sheet">
      <BConfirm v-if="leaving" :title="t('workflow.leave.title')" :body="t('workflow.leave.body')" :action="t('workflow.leave.action')" :cancel="t('workflow.leave.stay')"
        @confirm="emit('back')" @cancel="leaving = false" />
    </Transition>
  </section>
</template>
<style scoped>
.wf{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap-tile)}
.head{display:flex;align-items:center;gap:12px;padding:0}
.title{flex:1;min-width:0;display:grid;gap:2px}
.title h1{margin:0;font-size:var(--fs-headline);line-height:1.12;letter-spacing:-.02em;overflow-wrap:break-word;text-wrap:balance}
.meta{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (min-width: 768px){.title h1{font-size:var(--fs-large)}}
@media (max-height: 520px) and (orientation: landscape){.meta{display:none}.title h1{font-size:var(--fs-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.back{transform:rotate(180deg)}
.wf{--wf-bottom:calc(8px + env(safe-area-inset-bottom));--clear:calc(var(--dock) - var(--wf-bottom));height:calc(100dvh - var(--shell-top) - var(--wf-bottom));grid-template-rows:auto minmax(0,1fr)}
.wf.no-dock{--wf-bottom:0px;--clear:0px;--sheet-floor:0px}
.stage{display:grid;grid-template-columns:minmax(0,1fr);min-height:0}
.graph{display:flex;flex-direction:column;gap:8px;min-height:0}
.graph.canvas{position:relative;display:block}
.map-fill{height:100%}
.chrome{position:absolute;z-index:1;margin:0}
.where{top:8px;left:8px;right:72px;display:grid;justify-items:start;gap:8px;pointer-events:none}
.where>*{pointer-events:auto}
.history{top:8px;z-index:3}
.history-flow{align-self:end}
.wide .where,.wide .history{top:12px}
.crumbs{display:flex;align-items:center;gap:10px;min-width:0;max-width:100%;padding:4px 14px 4px 4px;border-radius:var(--r-pill)}
.exit{flex:none}
.crumbs ol{display:flex;align-items:center;gap:6px;margin:0;padding:0;list-style:none;min-width:0;overflow:hidden}
.crumbs li{display:flex;align-items:center;gap:6px;min-width:0}
.crumbs li+li::before{content:'›';color:var(--ink-muted)}
.crumb{font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crumb.now{color:var(--ink);font-weight:600}
.dock-gauge{position:absolute;left:0;bottom:0;width:0;height:var(--clear);visibility:hidden;pointer-events:none}
.wide .stage>*{grid-area:1/1}
.wide .stage>.graph{min-width:0}
.wide .stage>:not(.graph){justify-self:end;align-self:stretch;z-index:2;min-height:0}
/* 펼친 패널은 캔버스 높이를 채우고, 접은 패널은 머리 높이로 줄어든다(인스펙터의 접힘 높이가 이긴다: 아래 빈 면이 지도를 가리지 않게). */
.wide .stage>:not(.graph):not(.fold){height:auto}
</style>
