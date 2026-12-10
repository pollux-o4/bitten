<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BBentoGrid, BConfirm, BError, BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { computed, nextTick, ref, toRef, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { useLayoutEditor } from '../lib/layoutEditor';
import { useMedia } from '../lib/media';
import { editableIds, nodeIndex } from '../lib/nodeIndex';
import { changedValues, initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import { useSubgraphNav } from '../lib/subgraphNav';
import { workflowKind } from '../lib/workflowKind';
import { mapRows } from '../lib/workflowLibrary';
import { workflowNotes } from '../lib/workflowNotes';
import { nodeOrder, sectionsOf } from '../lib/workflowSections';
import MapEditBar from './MapEditBar.vue';
import NodeSheet from './NodeSheet.vue';
import WorkflowFileSheet from './WorkflowFileSheet.vue';
import WorkflowGraph from './WorkflowGraph.vue';
import WorkflowGuide from './WorkflowGuide.vue';
import WorkflowMap from './WorkflowMap.vue';
import WorkflowValues from './WorkflowValues.vue';

/**
 * WF-002 상세: 이번 실행 값 · 안내(노트) · 그래프 지도 · 파일. 좁은 화면은 할 일(값·실행)을 먼저, 그래프는 뒤에 둔다(점진적 공개). 배선과 저장 값은 ComfyUI 편집기에서, 여기서는 이번 실행 값만 바꾼다.
 * 지도에서 노드를 고르면(focus) 넓은 화면은 옆의 값 목록이 그 노드로 가고(지도는 고정), 좁은 화면은 노드 시트가 뜬다.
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
const wide = useMedia('(min-width: 1024px)');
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
/** 배치 편집은 지도를 손으로 끄는 일: 좁은 화면에선 지도 머리를 화면 위로 올려 실행 줄에 가리지 않게 한다. */
watch(editing, async (on) => {
  if (!on) return;
  goTo(0);
  if (wide.value) return;
  await nextTick();
  document.querySelector('.graph')?.scrollIntoView({ block: 'start' });
});
/** 같은 노드를 다시 눌러도 다시 데려가도록 한 번 비운다. */
async function select(id: string) {
  focus.value = '';
  await nextTick();
  focus.value = id;
}
/** 노드 시트: 고른 노드의 값과 값 목록 순서 안의 위치. */
const order = computed(() => nodeOrder(sections.value));
const sheet = computed(() => {
  const id = focus.value;
  const e = id ? index.value.get(id) : undefined;
  if (wide.value || editing.value || !e?.options.length) return undefined;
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
  <section class="wf">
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

    <BBentoGrid :columns="wide ? 5 : 4" class="grid">
      <BTile :span="wide ? 2 : 4" :label="t('workflow.tile.values')" class="values">
        <p v-if="workflow.blocked" class="b-err" role="alert">
          <BIcon name="alert" :size="16" />이 엔진에서는 실행할 수 없어요: {{ workflow.blocked }}. ComfyUI에서 노드를 설치하거나 고친 뒤 다시 열어 주세요.
        </p>
        <form v-else class="b-form" @submit.prevent="run">
          <p v-if="workflow.notes.length" class="b-meta" role="note">
            <BIcon name="alert" :size="16" />ComfyUI 확장 값 {{ workflow.notes.length }}개는 여기서 실행할 때 빠져요: {{ workflow.notes.join(' · ') }}
          </p>
          <WorkflowValues v-model="values" v-model:focus="focus" v-model:hover="hover" :sections="sections" :titles="titles" :descs="descs" :follow="wide" />
          <div class="b-row actions docked">
            <BPressButton variant="secondary" type="button" @click="promote">커스텀으로</BPressButton>
            <BPressButton variant="primary" type="submit" class="b-go" :loading="busy.is('run')">실행</BPressButton>
          </div>
          <BError :text="bitten.state.error" />
        </form>
      </BTile>
      <BTile v-if="notes.length" :span="wide ? 2 : 4" :label="t('workflow.tile.notes')" class="notes">
        <WorkflowGuide :notes="notes" />
      </BTile>
      <BTile :span="wide ? 3 : 4" :rows="wide && notes.length ? 2 : 1" :label="t('workflow.tile.graph')" class="graph" :class="{ pinned: wide }" @keydown="editor.key">
        <MapEditBar v-if="draft.layout.value && !here" :editor="editor" :error="bitten.state.error" />
        <nav v-if="here" class="crumbs" :aria-label="t('workflow.sub.where')">
          <BPressButton shape="round" class="exit" :label="t('workflow.sub.exit')" @click="goTo(inside.length - 1)"><BIcon name="chevron" class="back" :size="18" /></BPressButton>
          <ol>
            <li><BPressButton variant="plain" class="crumb" @click="goTo(0)">{{ t('workflow.sub.root') }}</BPressButton></li>
            <li v-for="(c, i) in crumbs" :key="c.path" :aria-current="i === crumbs.length - 1 ? 'location' : undefined">
              <BPressButton v-if="i < crumbs.length - 1" variant="plain" class="crumb" @click="goTo(i + 1)">{{ c.name }}</BPressButton>
              <span v-else class="crumb now">{{ c.name }}</span>
            </li>
          </ol>
        </nav>
        <Transition :name="dir" mode="out-in">
          <WorkflowMap v-if="shown" :key="here" :layout="shown" :rows="rows" :editable="editable" :enterable="subs" :labels="titles" :descs="descs" :fill="wide" :focus="focus" :hover="hover"
            :editing="editing && !here" :fit-tick="editor.fitTick.value" @select="select" @enter="nav.enter" @movestart="draft.begin" @move="draft.move" />
        </Transition>
        <WorkflowGraph v-if="!draft.layout.value" :groups="workflow.groups" />
        <p v-if="editing" class="b-meta">{{ t('workflow.edit.hint') }}</p>
      </BTile>
    </BBentoGrid>
    <Transition name="v-sheet">
      <BConfirm v-if="leaving" :title="t('workflow.leave.title')" :body="t('workflow.leave.body')" :action="t('workflow.leave.action')" :cancel="t('workflow.leave.stay')"
        @confirm="emit('back')" @cancel="leaving = false" />
    </Transition>
    <NodeSheet v-if="sheet" v-model="values" v-bind="sheet" :total="order.length" @step="step" @close="focus = ''" />
  </section>
</template>
<style scoped>
.wf{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap-tile)}
.head{display:flex;align-items:center;gap:12px;padding:0}
.title{flex:1;min-width:0;display:grid;gap:2px}
.title h1{margin:0;font-size:var(--fs-headline);line-height:1.12;letter-spacing:-.02em;overflow-wrap:break-word;text-wrap:balance}
.meta{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (min-width: 768px){.title h1{font-size:var(--fs-large)}}
.back{transform:rotate(180deg)}
/* 넓은 화면: 그래프는 왼쪽 두 줄을 차지하고, 값 목록을 내리는 동안 제자리에 머문다. 좁은 화면: 그래프는 맨 뒤. */
.grid{grid-auto-flow:row dense}
.pinned{position:sticky;top:12px;align-self:start;order:-1}
/* 실행 줄은 탭 바 위(--dock)에 붙어 늘 손이 닿는다(피츠). */
/* 타일의 overflow:hidden은 스크롤 상자를 만들어 sticky가 타일에 붙는다. clip은 자르기만 해서 실행 줄이 화면 아래에 붙는다. */
.values{overflow:clip}

.actions{justify-content:flex-end}
.actions.docked{position:sticky;bottom:var(--dock);z-index:2;margin:0 calc(var(--pad-tile) * -1);padding:12px var(--pad-tile);
  background:linear-gradient(to bottom,transparent,var(--canvas) 40%)}
.actions.docked :deep(.b-go){flex:1}
/* 실행 줄과 탭 바 사이 틈으로 아래 칸이 비치지 않게 같은 면으로 채운다(타일의 clip이 가장자리를 자른다). */
.actions.docked::after{content:'';position:absolute;inset:100% 0 auto;height:var(--dock);background:var(--canvas);pointer-events:none}
.crumbs{display:flex;align-items:center;gap:10px;margin-bottom:8px;min-width:0}
.exit{flex:none}
.crumbs ol{display:flex;align-items:center;gap:6px;margin:0;padding:0;list-style:none;min-width:0;overflow:hidden}
.crumbs li{display:flex;align-items:center;gap:6px;min-width:0}
.crumbs li+li::before{content:'›';color:var(--ink-muted)}
.crumb{font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.crumb.now{color:var(--ink);font-weight:600}
/* 넓은 화면: 지도와 값 목록이 나란히 제자리에 머문다(목록과 상세). 값 목록만 제 안에서 스크롤해 노드를 고를 때 지도가 밀려나지 않는다. */
@media (min-width: 1024px){
  .wf{height:calc(100dvh - var(--shell-top) - var(--shell-bottom));grid-template-rows:auto minmax(0,1fr)}
  .grid{min-height:0;height:100%;grid-auto-rows:minmax(0,auto);align-content:start}
  .values{max-height:100%;overflow:hidden auto;overscroll-behavior:contain}
  .actions.docked{bottom:0}
  .actions.docked::after{content:none}
}</style>
