<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BConfirm, BIcon, BPressButton, t, useHeight } from '@bitten/ui';
import { type ComponentPublicInstance, computed, nextTick, ref, toRef, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { useCoveredBottom } from '../lib/covered';
import { useLayoutEditor } from '../lib/layoutEditor';
import { useCanvasWide, useMedia } from '../lib/media';
import { editableIds, nodeIndex } from '../lib/nodeIndex';
import { changedValues, initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import { useSubgraphNav } from '../lib/subgraphNav';
import { workflowKind } from '../lib/workflowKind';
import { mapRows } from '../lib/workflowLibrary';
import { workflowNotes } from '../lib/workflowNotes';
import { nodeOrder, sectionsOf } from '../lib/workflowSections';
import MapEditBar from './MapEditBar.vue';
import WorkflowFileSheet from './WorkflowFileSheet.vue';
import WorkflowGraph from './WorkflowGraph.vue';
import WorkflowInspector from './WorkflowInspector.vue';
import WorkflowMap from './WorkflowMap.vue';

/**
 * WF-002 상세: 그래프 캔버스가 화면을 채우고, 이번 실행 값은 그 위에 뜬 인스펙터 하나에서 정하고 실행한다(지도와 값을 두 번 보이지 않는다).
 * 지도에서 노드를 고르면(focus) 인스펙터가 그 노드의 값만 보인다. 넓은 화면은 옆에 뜬 패널, 좁은 화면은 세 멈춤 바텀시트. 배선과 저장 값은 ComfyUI 편집기에서 바꾼다.
 * WF-003 배치 편집: 끌어 옮기기·자동 정리를 초안에 모았다가 저장하면 ComfyUI 파일의 위치만 바꾼다(원본은 .bak).
 * 편집 단축키: ⌘/Ctrl+Z 되돌리기 · ⇧⌘Z/Ctrl+Y 다시 · 화살표 1px(Shift 10px) 고른 노드 옮기기 · Esc 끝내기.
 */
const props = defineProps<{ workflow: WorkflowDetailDto }>();
const emit = defineEmits<{ back: []; opened: [id: string]; removed: []; promoted: [customId: string] }>();
const bitten = useBitten();
const busy = useBusy<'run'>();
/** 파일(이름·폴더·복제·삭제)은 실행마다 쓰지 않아 머리의 ⋯ 시트로 접는다(목록의 ⋯와 같은 시트). */
const filing = ref<HTMLElement>();

const values = ref<Record<string, unknown>>({});
/** 값 패널을 머리만 남기고 접었나(캔버스 빈 곳 누르기·접기 단추). 노드를 고르면 펴진다. */
const folded = ref(false);
/** 캔버스 빈 곳: 고른 노드를 풀고 값 패널을 접어 지도를 넓게 본다(지도 앱 관례). */
function blank() {
  focus.value = '';
  folded.value = true;
}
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

const editor = useLayoutEditor(
  toRef(() => props.workflow),
  focus,
  {
    arrange: bitten.arrangeWorkflow,
    save: bitten.saveLayout,
    reload: bitten.reloadWorkflow,
  },
);
const { draft, editing } = editor;
/** 저장 안 한 배치가 있으면 나가기 전에 묻는다. */
const leaving = ref(false);
function back() {
  if (editor.pending()) leaving.value = true;
  else emit('back');
}
const wide = useCanvasWide();
/**
 * 탭 바는 데스크톱에서만 남긴다. 휴대폰·태블릿의 상세는 값을 고치고 실행하는 집중 화면이라 탭 바를 숨기고(돌아가기 = 머리의 뒤로 단추),
 * 시트·인스펙터가 화면 아래의 유일한 면이 된다(떠 있는 막대 두 개가 겹쳐 보이지 않게, 캔버스는 그만큼 넓게).
 */
const keepDock = useMedia('(min-width: 1024px)');
/** 확대 막대가 맞춤 단추 하나로 줄어드는 폭(MapZoomBar와 같은 경계). 왼쪽 위 막대가 그 앞에서 멈춘다. */
const zoomCompact = useMedia('(max-width: 600px)');
const ZOOM_COMPACT_PX = 72;
/** 넓은 화면에서 캔버스 위에 뜨는 인스펙터 너비와 캔버스 가장자리와의 틈(px). 지도는 이 띠를 피해 맞춘다. */
const PANEL_WIDE_PX = 360;
/** 휴대폰 가로(높이가 낮은 넓은 배치): 패널을 줄여 지도 폭을 돌려준다. */
const PANEL_SHORT_PX = 300;
const short = useMedia('(max-height: 520px)');
const PANEL_PX = computed(() => (short.value ? PANEL_SHORT_PX : PANEL_WIDE_PX));
const PANEL_GAP_PX = 12;
/** 넓은 화면 확대 막대(−·%·+·맞춤)가 차지하는 폭: 왼쪽 위 막대가 그 앞에서 멈춘다. */
const ZOOM_BAR_PX = 240;
/** 지도가 피할 오른쪽 띠: 넓은 화면에서 인스펙터가 떠 있을 때만(배치 편집 중엔 내린다). */
/** 왼쪽 위에 뜬 경로·배치 편집 자리의 높이: 편집 막대가 줄바꿈되면 지도가 그만큼 아래에서 맞춘다. */
const where = ref<HTMLElement>();
const whereH = useHeight(where);
const panelInset = computed(() => (wide.value && !editing.value ? PANEL_PX.value + PANEL_GAP_PX * 2 : 0));
/** 넓은 화면: 캔버스는 화면 아래 끝까지 깔리고 탭 바가 그 위에 뜬다. 탭 바가 덮는 높이(--clear, 토큰 --dock에서 계산)를 재서 지도가 피해 맞춘다. */
const gauge = ref<HTMLElement>();
const clearH = useHeight(gauge);
/**
 * 좁은 화면: 캔버스도 화면 아래 끝까지 깔리고 바텀시트·탭 바가 그 위에 뜬다. 시트가 실제로 덮는 높이를 재서
 * 지도는 멈춘 뒤 한 번만 다시 맞추고(settled), 범례는 시트에 붙어 함께 오르내린다(live).
 */
const graphEl = ref<HTMLElement>();
const graphH = useHeight(graphEl);
const inspector = ref<ComponentPublicInstance>();
const sheetEl = computed(() => (wide.value ? undefined : (inspector.value?.$el as Element | undefined)));
const cover = useCoveredBottom(graphEl, sheetEl);
const insetBottom = computed(() => (wide.value ? clearH.value : cover.settled.value));
/**
 * 범례는 '점 찍힌 노드를 누르면 값으로 간다'는 첫 안내: 노드를 골라 값을 고치는 중(시트가 반 이상)에는 지도를 가리지 않게 숨기고,
 * 시트를 거의 끝까지 올려 캔버스 위로 밀려날 때도 숨긴다.
 */
const legendShown = computed(() => wide.value || (!focus.value && cover.live.value < graphH.value * 0.7));
const legendStyle = computed(() => (wide.value ? undefined : { bottom: `${cover.live.value + 8}px` }));
const panelStyle = computed(() =>
  wide.value
    ? {
        width: `${PANEL_PX.value}px`,
        margin: `${PANEL_GAP_PX}px ${PANEL_GAP_PX}px calc(var(--clear) + ${PANEL_GAP_PX}px)`,
      }
    : undefined,
);
/** 노드 id → 이름·설명·고치는 값(서브그래프 안쪽·상자의 바깥 값 포함). 지도·값 목록·시트가 함께 읽는다. */
const index = computed(() => nodeIndex(props.workflow));
const editable = computed(() => editableIds(index.value));
const titles = computed(() => new Map([...index.value].map(([id, e]) => [id, e.label])));
const descs = computed(() => new Map([...index.value].flatMap(([id, e]) => (e.desc ? [[id, e.desc] as const] : []))));
/** 값 칸 배치(옵션·배치가 바뀔 때만 다시 계산). 지도의 노드 고르기 ↔ 값 칸 강조는 focus·hover 둘로 잇는다. */
const sections = computed(() => sectionsOf(props.workflow.options, props.workflow.layout, titles.value));
/** 작성자 노트(사용법·모델 링크). 지도에서는 잘리므로 값 옆에서 글로 읽는다. */
const notes = computed(() => workflowNotes(props.workflow.layout));

/** 서브그래프 탐색(배치 편집은 최상위에서만). */
const subs = computed(() => props.workflow.layout?.subgraphs ?? {});
const nav = useSubgraphNav(subs, editing);
const { inside, here, dir, crumbs, goTo } = nav;
const shown = computed(() => {
  const s = here.value ? subs.value[here.value] : undefined;
  return s ? { nodes: s.nodes, links: s.links, groups: s.groups } : draft.layout.value;
});
const rows = computed(() => (shown.value ? mapRows(shown.value, props.workflow.options, values.value) : new Map()));
watch(focus, (id) => id && nav.reveal(id));
/** 배치 편집은 최상위 지도에서만. */
watch(editing, (on) => on && goTo(0));
/** 같은 노드를 다시 눌러도 다시 데려가도록 한 번 비운다. */
async function select(id: string) {
  focus.value = '';
  await nextTick();
  focus.value = id;
}
/** 인스펙터가 보일 노드: 고른 노드의 값과 값 목록 순서 안의 위치. */
const order = computed(() => nodeOrder(sections.value));
const node = computed(() => {
  const id = focus.value;
  const e = id ? index.value.get(id) : undefined;
  if (editing.value || !e?.options.length) return undefined;
  return { id, title: e.label, desc: e.desc, options: e.options, index: order.value.indexOf(id) };
});
function step(delta: 1 | -1) {
  const n = order.value.length;
  const at = order.value.indexOf(focus.value);
  focus.value = order.value[(at + delta + n) % n] ?? '';
}

/** 파일 이름은 _·- 뒤에서만 줄을 바꾼다(글자 중간에서 끊기지 않게). */
const breakable = (s: string) => s.replace(/([_\-.])/g, '$1\u200b');

/** 머리 보조 줄: 파일이 든 폴더 이름만(전체 경로는 도움말 풍선으로). */
const folderOf = (path: string) => path.split('/').slice(-2, -1)[0] ?? 'workflows';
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
  <!-- 셸의 폭 제한·아래 여백은 WorkflowView가 data-full-bleed로 푼다. 탭 바·시트가 덮는 자리는 이 화면이 피한다(넓은 배치 = --clear, 좁은 화면 = 시트 덮임 높이). -->
  <section class="wf" :class="{ wide, 'no-dock': !keepDock }" :data-covers-dock="keepDock ? undefined : ''">
    <header class="head">
      <BPressButton shape="round" label="목록으로" @click="back"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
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
          <WorkflowMap v-if="shown" :key="here" class="map-fill" :layout="shown" :rows="rows" :editable="editable" :enterable="subs" :labels="titles" :descs="descs" fill follow :inset-right="panelInset" :inset-top="whereH + 16" :inset-bottom="insetBottom" :focus="focus" :hover="hover"
            :editing="editing && !here" :fit-tick="editor.fitTick.value" @select="select" @blank="blank" @enter="nav.enter" @movestart="draft.begin" @move="draft.move" />
        </Transition>
        <!-- 왼쪽 위: 지금 어디·무슨 모드. 서브그래프 안이면 경로, 아니면 배치 편집 막대. -->
        <div ref="where" class="chrome where" :style="{ right: `${panelInset + (zoomCompact ? ZOOM_COMPACT_PX : ZOOM_BAR_PX)}px` }">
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
        <!-- 왼쪽 아래: 범례(평소) · 조작 도움말(배치 편집 중). -->
        <p v-if="shown && legendShown && (editing || editable.size)" class="chrome legend glass thick" :style="legendStyle">
          <template v-if="editing">{{ t('workflow.edit.hint') }}</template>
          <template v-else><i class="swatch" aria-hidden="true" />{{ t('workflow.map.hint') }}</template>
        </p>
        <WorkflowGraph v-if="!draft.layout.value" :groups="workflow.groups" />
        <i v-if="wide" ref="gauge" class="dock-gauge" aria-hidden="true" />
      </div>
      <Transition name="v-view">
        <WorkflowInspector v-if="!editing" ref="inspector" v-model="values" v-model:focus="focus" v-model:hover="hover" v-model:folded="folded" :sections="sections" :titles="titles" :descs="descs" :notes="notes"
          :node="node" :total="order.length" :blocked="workflow.blocked" :skipped="workflow.notes" :running="busy.is('run')" :error="bitten.state.error" :floating="wide" :style="panelStyle"
          @run="run" @promote="promote" @step="step" @close="focus = ''" />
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
.legend{left:8px;bottom:8px;display:inline-flex;align-items:center;gap:8px;max-width:min(70%,520px);padding:8px 14px;border-radius:var(--r-pill);font-size:var(--fs-footnote);color:var(--ink-muted)}
.swatch{flex:none;width:10px;height:10px;border-radius:50%;background:var(--tint)}
.crumbs{display:flex;align-items:center;gap:10px;min-width:0;max-width:100%;padding:4px 14px 4px 4px;border-radius:var(--r-pill)}
.exit{flex:none}
.crumbs ol{display:flex;align-items:center;gap:6px;margin:0;padding:0;list-style:none;min-width:0;overflow:hidden}
.crumbs li{display:flex;align-items:center;gap:6px;min-width:0}
.crumbs li+li::before{content:'›';color:var(--ink-muted)}
.crumb{font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crumb.now{color:var(--ink);font-weight:600}
/*
 * 넓은 배치(useCanvasWide): 캔버스가 창 폭과 아래 끝(작은 여백)까지 채우고, 인스펙터는 캔버스 오른쪽 위에 뜬다(지도는 inset-right로 그 띠를 피해 맞춘다).
 * 탭 바는 캔버스 위에 뜨고, 떠 있는 면(범례·미니맵·인스펙터)은 그 위(--clear)에서 멈춘다.
 */
.wide .legend{bottom:calc(var(--clear) + 8px)}
.dock-gauge{position:absolute;left:0;bottom:0;width:0;height:var(--clear);visibility:hidden;pointer-events:none}
.wide .stage>*{grid-area:1/1}
.wide .stage>.graph{min-width:0}
.wide .stage>:not(.graph){justify-self:end;align-self:stretch;z-index:2;min-height:0;height:auto}
</style>
