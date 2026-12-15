<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BConfirm, BIcon, BPressButton, t } from '@bitten/ui';
import { type ComponentPublicInstance, computed, nextTick, ref, toRef, watch } from 'vue';
import { useCanvasLayout } from '../lib/canvasLayout';
import { useReturn } from '../lib/comfySync';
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
import WorkflowFileSheet from './WorkflowFileSheet.vue';
import WorkflowGraph from './WorkflowGraph.vue';
import WorkflowHistory from './WorkflowHistory.vue';
import WorkflowInspector from './WorkflowInspector.vue';
import WorkflowMap from './WorkflowMap.vue';
import WorkflowRunStatus from './WorkflowRunStatus.vue';

/**
 * WF-002 상세: 그래프 캔버스가 화면을 채우고, 이번 실행 값은 그 위에 뜬 인스펙터 하나에서 정하고 실행한다(지도와 값을 두 번 보이지 않는다).
 * 지도에서 노드를 고르면(focus) 인스펙터가 그 노드의 값만 보인다. 넓은 화면은 옆에 뜬 패널, 좁은 화면은 세 멈춤 바텀시트. 배선과 저장 값은 ComfyUI 편집기에서 바꾼다.
 * WF-003 편집: 끌어 옮기기·자동 정리와 기본값을 모았다가 저장하면 ComfyUI 파일의 위치·기본값만 바꾼다(원본은 .bak).
 * 편집 단축키: ⌘/Ctrl+Z 되돌리기 · ⇧⌘Z/Ctrl+Y 다시 · 화살표 1px(Shift 10px) 고른 노드 옮기기 · Esc 끝내기.
 */
const props = defineProps<{ workflow: WorkflowDetailDto }>();
const emit = defineEmits<{
  back: [];
  opened: [id: string];
  removed: [];
  promoted: [customId: string];
  open: [asset: string];
}>();
const bitten = useBitten();
/** 파일(이름·폴더·복제·삭제)은 실행마다 쓰지 않아 머리의 ⋯ 시트로 접는다(목록의 ⋯와 같은 시트). */
const filing = ref<HTMLElement>();

/** 값 패널을 머리만 남기고 접었나(캔버스 빈 곳 누르기·접기 단추). 노드를 고르면 펴진다. */
const folded = ref(false);
/** 캔버스 빈 곳: 고른 노드를 풀고 값 패널을 접어 지도를 넓게 본다(지도 앱 관례). */
function blank() {
  focus.value = '';
  folded.value = true;
}
const { values, view, changes } = useRunValues(
  toRef(() => props.workflow),
  bitten.workflowOptions,
  () => (focus.value = ''),
);

/** 노드 id → 이름·설명·고치는 값(서브그래프 안쪽·상자의 바깥 값 포함). 지도·값 목록·시트가 함께 읽는다. */
const index = computed(() => nodeIndex(view.value));
const titles = computed(() => new Map([...index.value].map(([id, e]) => [id, e.label])));
const descs = computed(() => new Map([...index.value].flatMap(([id, e]) => (e.desc ? [[id, e.desc] as const] : []))));
/** 값 칸 배치(옵션·배치가 바뀔 때만 다시 계산). 지도의 노드 고르기 ↔ 값 칸 강조는 focus·hover 둘로 잇는다. */
const sections = computed(() => sectionsOf(view.value.options, props.workflow.layout, titles.value));
const order = computed(() => nodeOrder(sections.value));
const { focus, hover, editable, node, select, step, firstOf } = useNodeSelection(index, order);

const editor = useLayoutEditor(
  toRef(() => props.workflow),
  focus,
  {
    arrange: bitten.arrangeWorkflow,
    save: bitten.saveLayout,
    reload: bitten.reloadWorkflow,
  },
  () => defaultValues(changes(), view.value.options),
);
const { draft, editing } = editor;
/** ComfyUI에서 저장하고 돌아오면 새 내용을 받는다. 편집 중에는 초안을 지키고 저장할 때 알린다(409). */
useReturn(async () => {
  await bitten.loadLibrary();
  const { id, modified } = props.workflow;
  const file = bitten.state.workflows.find((w) => w.id === id);
  if (file && file.modified !== modified && !editing.value) await bitten.reloadWorkflow(id);
});
/** 저장 안 한 배치가 있으면 나가기 전에 묻는다. */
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
/** 작성자 노트(사용법·모델 링크). 지도에서는 잘리므로 값 옆에서 글로 읽는다. */
const notes = computed(() => workflowNotes(props.workflow.layout));

/** 서브그래프 탐색(편집은 최상위에서만). */
const subs = computed(() => props.workflow.layout?.subgraphs ?? {});
const nav = useSubgraphNav(subs, editing);
const { inside, here, dir, crumbs, goTo } = nav;
const shown = computed(() => {
  const s = here.value ? subs.value[here.value] : undefined;
  return s ? { nodes: s.nodes, links: s.links, groups: s.groups } : draft.layout.value;
});
const rows = computed(() => (shown.value ? mapRows(shown.value, view.value.options, values.value) : new Map()));
watch(focus, (id) => id && nav.reveal(id));
/** 편집은 최상위 지도에서만. */
watch(editing, (on) => on && goTo(0));
const start = computed(() => firstOf(shown.value?.nodes.map((n) => n.id) ?? []));

/**
 * WF-003 지도 칸 인라인 편집: 값 패널과 같은 values를 고친다. 켜고 끄기는 누르면 바로 뒤집고, 나머지는 칸 그 자리가 입력이 된다.
 * 편집이 끝나면(저장·취소) 카드도 닫는다.
 */
const cell = ref<{ key: string; el: SVGGElement }>();
const cellOption = computed(() => view.value.options.find((o) => o.key === cell.value?.key));
function editCell(key: string, el: SVGGElement) {
  const o = view.value.options.find((x) => x.key === key);
  // 이미지 칸은 기본값으로 쓰지 않는다(WF-003): 칸 대신 노드를 고른다.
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

/** 파일 이름은 _·- 뒤에서만 줄을 바꾼다(글자 중간에서 끊기지 않게). */
const breakable = (s: string) => s.replace(/([_\-.])/g, '$1\u200b');

/** 머리 보조 줄: 파일이 든 폴더 이름만(전체 경로는 도움말 풍선으로). */
const folderOf = (path: string) => path.split('/').slice(-2, -1)[0] ?? 'workflows';
const { job, engine, running, run, cancel } = useWorkflowRun(() => props.workflow, changes);
/** 실행 기록(오른쪽 위). 「이 값으로」는 그때 보낸 값을 파일 값 위에 채운다(그 사이 사라진 칸은 버린다). */
const turns = computed(() =>
  runHistory(bitten.state.jobs, bitten.state.assets, props.workflow.id).map((turn) => ({
    ...turn,
    note: turnNote(turn.values, view.value.options),
  })),
);
// 좌우 8px 대칭. 아래는 시트가 덮은 띠와 맞춤 단추(44 + 여백 8·8) 위에서 멈춘다: 단추가 면 밑으로 비죽 나오지 않게.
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
  // 지금 고친 값을 덮으므로 되돌릴 길을 함께 준다.
  notify({
    message: t('workflow.history.applied'),
    undo: async () => {
      values.value = before;
    },
  });
}
const promoting = ref(false);
/** 커스텀으로: 만들고 홈(편집 시트)으로 간다. 화면이 바뀌므로 무엇이 생겼는지 알리고 되돌릴 길을 준다(CUS-001). */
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
  <!-- 셸의 폭 제한·아래 여백은 WorkflowView가 data-full-bleed로 푼다. 탭 바·시트가 덮는 자리는 이 화면이 피한다(넓은 배치 = --clear, 좁은 화면 = 시트 덮임 높이). -->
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
            :editing="editing && !here" :fit-tick="editor.fitTick.value" @select="select" @blank="blank" @enter="nav.enter" @movestart="draft.begin" @move="draft.move" @widget="editCell" />
        </Transition>
        <MapInlineEdit v-if="editing && cell && cellOption" :key="cell.key" v-model="cellValue" :option="cellOption" :label="optionLabel(cellOption)" :cell="cell.el" @close="cell = undefined" />
        <!-- 왼쪽 위: 지금 어디·무슨 모드. 서브그래프 안이면 경로, 아니면 편집 막대. -->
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
        <!-- 오른쪽 위: 실행 기록. 누를 때만 아래로 펼친다. 편집 중에는 내린다(한 번에 한 모드). 지도가 없는 API 형식은 단계 묶음 위 오른쪽. -->
        <WorkflowHistory v-if="!editing" :class="shown ? 'chrome history' : 'history-flow'" :style="shown ? historyStyle : undefined" :turns="turns" :progress="job && (job.status === 'queued' || job.status === 'running') ? job.progress : undefined" @apply="recall" @open="emit('open', $event)" />
        <WorkflowGraph v-if="!draft.layout.value" :groups="workflow.groups" />
        <i v-if="wide" ref="gauge" class="dock-gauge" aria-hidden="true" />
      </div>
      <Transition name="v-view">
        <WorkflowInspector v-if="!editing" :edge="!keepDock" ref="inspector" v-model="values" v-model:focus="focus" v-model:hover="hover" v-model:folded="folded" :sections="sections" :titles="titles" :descs="descs" :notes="notes"
          :node="node" :total="order.length" :editor="workflow.editor" :path="workflow.path" :blocked="view.blocked" :skipped="workflow.notes" :running="running" :error="bitten.state.error" :floating="wide" :style="panelStyle"
          :promoting="promoting" @run="run" @promote="promote" @step="step" @close="focus = ''">
          <template v-if="job" #status><WorkflowRunStatus :job="job" :engine="engine" @cancel="cancel" @open="emit('open', $event)" /></template>
        </WorkflowInspector>
      </Transition>
    </div>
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
/* 휴대폰 가로: 높이가 귀해 경로 줄을 숨기고 제목을 한 줄로 줄인다(값 칸이 패널 안에 보이게). */
@media (max-height: 520px) and (orientation: landscape){.meta{display:none}.title h1{font-size:var(--fs-title);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.back{transform:rotate(180deg)}
/* 캔버스가 머리 아래부터 화면 아래 끝(작은 여백)까지 채운다. 탭 바·바텀시트(좁은 화면)·인스펙터(넓은 배치)는 그 위에 뜬다. */
.wf{--wf-bottom:calc(8px + env(safe-area-inset-bottom));--clear:calc(var(--dock) - var(--wf-bottom));height:calc(100dvh - var(--shell-top) - var(--wf-bottom));grid-template-rows:auto minmax(0,1fr)}
/* 탭 바를 숨긴 화면: 덮는 띠가 없고(--clear 0), 바텀시트는 캔버스 아래 끝에 맞춰 붙는다. */
.wf.no-dock{--clear:0px;--sheet-floor:var(--wf-bottom)}
.stage{display:grid;grid-template-columns:minmax(0,1fr);min-height:0}
.graph{display:flex;flex-direction:column;gap:8px;min-height:0}
/* 캔버스가 칸 전체, 나머지는 그 위에 뜬다(자리는 역할로 고정: WF-002 상세 화면 구조). */
.graph.canvas{position:relative;display:block}
.map-fill{height:100%}
.chrome{position:absolute;z-index:1;margin:0}
.where{top:8px;left:8px;right:72px;display:grid;justify-items:start;gap:8px;pointer-events:none}
.where>*{pointer-events:auto}
.history{top:8px;z-index:3}
.history-flow{align-self:end}
/* 넓은 화면: 캔버스 위 세 면(편집 막대·실행 기록·값 패널)이 같은 윗선(패널 바깥 여백 12px)에 선다. */
.wide .where,.wide .history{top:12px}
.crumbs{display:flex;align-items:center;gap:10px;min-width:0;max-width:100%;padding:4px 14px 4px 4px;border-radius:var(--r-pill)}
.exit{flex:none}
.crumbs ol{display:flex;align-items:center;gap:6px;margin:0;padding:0;list-style:none;min-width:0;overflow:hidden}
.crumbs li{display:flex;align-items:center;gap:6px;min-width:0}
.crumbs li+li::before{content:'›';color:var(--ink-muted)}
.crumb{font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crumb.now{color:var(--ink);font-weight:600}
/*
 * 넓은 배치(useCanvasWide): 캔버스가 창 폭과 아래 끝(작은 여백)까지 채우고, 인스펙터는 캔버스 오른쪽 위에 뜬다(지도는 inset-right로 그 띠를 피해 맞춘다).
 * 탭 바는 캔버스 위에 뜨고, 떠 있는 면(도움말·미니맵·인스펙터)은 그 위(--clear)에서 멈춘다.
 */
.dock-gauge{position:absolute;left:0;bottom:0;width:0;height:var(--clear);visibility:hidden;pointer-events:none}
.wide .stage>*{grid-area:1/1}
.wide .stage>.graph{min-width:0}
.wide .stage>:not(.graph){justify-self:end;align-self:stretch;z-index:2;min-height:0}
/* 펼친 패널은 캔버스 높이를 채우고, 접은 패널은 머리 높이로 줄어든다(인스펙터의 접힘 높이가 이긴다: 아래 빈 면이 지도를 가리지 않게). */
.wide .stage>:not(.graph):not(.fold){height:auto}
</style>
