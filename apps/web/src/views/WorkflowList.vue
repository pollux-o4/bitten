<script setup lang="ts">
import type { WorkflowDto } from '@bitten/contracts';
import {
  BBentoGrid,
  BFileButton,
  BIcon,
  BListGroup,
  BListRow,
  BModalSheet,
  BPressButton,
  BSearch,
  BTile,
  t,
} from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { usePersistedSet } from '../lib/persisted';
import { useBitten } from '../lib/store';
import { workflowKind } from '../lib/workflowKind';
import { groupByFolder, since } from '../lib/workflowLibrary';
import WorkflowFileTile from './WorkflowFileTile.vue';
import WorkflowFolderSheet from './WorkflowFolderSheet.vue';
import WorkflowNewFolder from './WorkflowNewFolder.vue';

/** WF-002 목록: 올리기(고르기·끌어 놓기) · 찾기 · 폴더 접기 · 파일과 폴더 관리(⋯). 고르면 open으로 알린다. */
const props = defineProps<{ notice?: string }>();
const emit = defineEmits<{ open: [id: string] }>();
const bitten = useBitten();
const { state } = bitten;
const ACCEPT = '.json,.png,.webp';
const SEARCH_FROM = 8;
const FOLD_FROM = 12;

const busy = useBusy<'import' | 'refresh'>();
const query = ref('');
const problem = ref('');
const over = ref(false);

const folders = computed(() => groupByFolder(state.workflows, query.value));
/** 처음엔 최상위만 펼친다(목록이 길 때 첫 화면 비용을 줄인다). 사용자가 바꾼 상태는 기억한다. */
const opened = usePersistedSet('bitten.workflow.folders', ['']);
const isOpen = (dir: string) => !!query.value.trim() || state.workflows.length <= FOLD_FROM || opened.has(dir);

/** 엔진이 둘 이상일 때만 엔진 이름이 구분 단서가 된다. */
const multiEngine = computed(() => new Set(state.workflows.map((w) => w.engine)).size > 1);
const meta = (w: { name: string; engine: string; modified: number }) =>
  [workflowKind(w.name).label, since(w.modified), multiEngine.value ? w.engine.toUpperCase() : '']
    .filter(Boolean)
    .join(' · ');

/** 열린 관리 시트 하나: 워크플로 · 폴더 · 새 폴더. */
type Sheet = { kind: 'file'; workflow: WorkflowDto } | { kind: 'folder'; dir: string } | { kind: 'new' };
const sheet = ref<Sheet>();
const said = ref('');
watch(sheet, (s) => {
  // 새로 시작하는 동작에 지난 결과·오류가 남아 보이지 않게 한다.
  if (s) state.error = said.value = '';
});
function done(text: string) {
  sheet.value = undefined;
  said.value = text;
}
/** 이름·폴더를 바꾸거나 복제한 뒤. 목록에 머물고, 옛 파일이 없어졌으면 그 상세를 버린다. */
function saved(was: string, id: string) {
  if (!state.workflows.some((w) => w.id === was)) bitten.forgetWorkflow(was);
  done(t('workflow.file.saved', { name: state.workflows.find((w) => w.id === id)?.name ?? '' }));
}
function removed(was: string, name: string) {
  bitten.forgetWorkflow(was);
  done(t('workflow.file.removed', { name }));
}

const fits = (f: File) => ACCEPT.split(',').some((x) => f.name.toLowerCase().endsWith(x));
function reject(names: string[]) {
  problem.value = `워크플로 파일이 아니에요: ${names.join(', ')} (${ACCEPT})`;
}
async function take(files: File[]) {
  problem.value = '';
  const last = await busy.during('import', async () => {
    let id: string | undefined;
    for (const f of files) id = (await bitten.importWorkflow(f))?.id ?? id;
    return id;
  });
  if (files.length === 1 && last) emit('open', last);
}
function drop(e: DragEvent) {
  over.value = false;
  const files = [...(e.dataTransfer?.files ?? [])];
  const bad = files.filter((f) => !fits(f));
  if (bad.length < files.length) void take(files.filter(fits));
  if (bad.length) reject(bad.map((f) => f.name));
}
</script>
<template>
  <section class="list" :class="{ over }" @dragover.prevent="over = true" @dragleave.self="over = false" @drop.prevent="drop">
    <header class="head">
      <h1 class="grow">워크플로</h1>
      <BPressButton shape="round" label="새로고침" :loading="busy.is('refresh')" @click="busy.during('refresh', bitten.loadLibrary)"><BIcon name="redo" :size="18" /></BPressButton>
      <BPressButton v-if="state.workflows.length" shape="round" :label="t('workflow.folder.new')" @click="sheet = { kind: 'new' }"><BIcon name="folderPlus" :size="18" /></BPressButton>
      <BFileButton label="워크플로 파일 고르기" :accept="ACCEPT" multiple :busy="busy.is('import')" @pick="take" @reject="reject"><BIcon name="upload" :size="18" />올리기</BFileButton>
    </header>

    <div class="tools">
      <BSearch v-if="state.workflows.length > SEARCH_FROM" v-model="query" label="워크플로 검색" placeholder="이름이나 폴더로 찾기" />
      <p v-if="!sheet && (problem || (!state.offline && state.error))" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ problem || state.error }}</p>
      <p v-else-if="said || props.notice" class="b-meta" role="status">{{ said || props.notice }}</p>
    </div>

    <BBentoGrid>
      <p v-if="query.trim() && !folders.length" class="b-meta span none" role="status">'{{ query.trim() }}' 검색 결과가 없어요.</p>
      <p v-if="!state.libraryLoaded && !state.offline" class="b-meta span none" role="status">워크플로 목록을 불러오는 중이에요</p>
      <BTile v-else-if="!state.workflows.length && !state.offline" :span="4" class="empty">
        <BIcon name="workflow" :size="28" />
        <b>워크플로가 아직 없어요</b>
        <p class="b-meta">ComfyUI에서 저장하면 여기에 자동으로 나타나요. JSON · PNG · WebP 파일을 올리거나 이 화면에 끌어 놓아도 돼요.</p>
      </BTile>
      <BListGroup v-for="[dir, items] in folders" :key="dir" class="span" :title="dir || '최상위'" icon="folder"
        :count="items.length" collapsible :open="isOpen(dir)" @update:open="opened.toggle(dir)">
        <template v-if="dir" #actions>
          <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: dir })" @click="sheet = { kind: 'folder', dir }"><BIcon name="more" :size="18" /></BPressButton>
        </template>
        <BListRow v-for="w in items" :key="w.id" :title="w.name" :meta="meta(w)" :icon="workflowKind(w.name).icon" @select="emit('open', w.id)">
          <template #actions>
            <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: w.name })" @click="sheet = { kind: 'file', workflow: w }"><BIcon name="more" :size="18" /></BPressButton>
          </template>
        </BListRow>
      </BListGroup>
    </BBentoGrid>

    <Transition name="v-sheet">
      <BModalSheet v-if="sheet?.kind === 'file'" :title="sheet.workflow.name" :close-label="t('workflow.sheet.close')" @close="sheet = undefined">
        <WorkflowFileTile :workflow="sheet.workflow" @opened="saved(sheet.workflow.id, $event)" @removed="removed(sheet.workflow.id, $event)" />
      </BModalSheet>
      <WorkflowFolderSheet v-else-if="sheet?.kind === 'folder'" :dir="sheet.dir" @close="sheet = undefined" @done="done" />
      <WorkflowNewFolder v-else-if="sheet" @close="sheet = undefined" @done="done" />
    </Transition>
    <Transition name="v-rise">
      <div v-if="over" class="drop-hint" aria-hidden="true"><BIcon name="upload" :size="28" />놓으면 가져와요</div>
    </Transition>
  </section>
</template>
<style scoped>
.head{display:flex;align-items:center;gap:10px}
.grow{flex:1}
.tools{display:grid;gap:8px;margin:12px 0}
.tools p{margin:0;display:flex;align-items:center;gap:6px}
.span{grid-column:1/-1}
.none{padding:8px 2px}
.empty{display:grid;justify-items:center;gap:6px;text-align:center;padding:32px var(--pad-tile);color:var(--ink-muted)}
.empty b{color:var(--ink)}
.empty p{max-width:44ch;margin:0;text-wrap:balance}
.over{outline:2px dashed var(--tint);outline-offset:-8px;border-radius:var(--r-control)}
.drop-hint{position:fixed;inset:auto 0 50% 0;margin:auto;width:max-content;display:flex;align-items:center;gap:10px;padding:14px 20px;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);font-weight:600;pointer-events:none}
</style>
