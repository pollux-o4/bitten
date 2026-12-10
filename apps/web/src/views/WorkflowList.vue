<script setup lang="ts">
import {
  BBentoGrid,
  BEmpty,
  BError,
  BFileButton,
  BFolderShelf,
  BIcon,
  BListGroup,
  BListRow,
  BPressButton,
  BSearch,
  BSkeleton,
  t,
} from '@bitten/ui';
import { computed, ref } from 'vue';
import { useBusy } from '../lib/busy';
import { usePersisted } from '../lib/persisted';
import { useBitten } from '../lib/store';
import { workflowKind } from '../lib/workflowKind';
import { engineTags, groupByFolder, type ManageTarget, SEARCH_FROM, since } from '../lib/workflowLibrary';
import WorkflowManager from './WorkflowManager.vue';

/** WF-002 목록: 올리기(고르기·끌어 놓기) · 찾기 · 폴더 선반 · 파일과 폴더 관리(⋯). 고르면 open으로 알린다. */
const emit = defineEmits<{ open: [id: string] }>();
const bitten = useBitten();
const { state, engineLabels } = bitten;
const ACCEPT = '.json,.png,.webp';

const busy = useBusy<'import' | 'refresh'>();
const query = ref('');
const problem = ref('');
const over = ref(false);

const searching = computed(() => !!query.value.trim());
const folders = computed(() => groupByFolder(state.workflows, query.value));
/** 찾는 동안은 모든 폴더를 목록으로, 아니면 최상위 파일은 목록 · 이름 있는 폴더는 선반(하나만 펼침). */
const top = computed(() => (searching.value ? folders.value : folders.value.filter(([dir]) => !dir)));
const named = computed(() => (searching.value ? [] : folders.value.filter(([dir]) => dir)));
const byDir = computed(() => new Map(named.value));
const itemsOf = (dir: string) => byDir.value.get(dir) ?? [];
const shelf = computed(() => named.value.map(([dir, items]) => ({ dir, count: items.length })));
/** 펼친 폴더 기억. 사라진 폴더면 닫힌 것으로 본다. */
const picked = usePersisted('bitten.workflow.open', '');
const open = computed({
  get: () => (byDir.value.has(picked.value) ? picked.value : ''),
  set: (dir: string) => {
    picked.value = dir;
  },
});

const tag = computed(() => engineTags(state.workflows, engineLabels.value));
const meta = (w: { name: string; engine: string; modified: number }) =>
  [workflowKind(w.name).label, since(w.modified), tag.value(w.engine)].filter(Boolean).join(' · ');

/** 열린 관리 시트와 그것을 연 버튼(시트가 그 옆에서 열린다). */
const managing = ref<ManageTarget>();
const anchor = ref<HTMLElement>();
function manage(e: MouseEvent, target: ManageTarget) {
  anchor.value = e.currentTarget as HTMLElement;
  managing.value = target;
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
  <section class="view list" :class="{ over }" @dragover.prevent="over = true" @dragleave.self="over = false" @drop.prevent="drop">
    <header class="head">
      <h1 class="grow">워크플로</h1>
      <BPressButton shape="round" label="새로고침" :loading="busy.is('refresh')" @click="busy.during('refresh', bitten.loadLibrary)"><BIcon name="redo" :size="18" /></BPressButton>
      <BPressButton v-if="state.workflows.length" shape="round" :label="t('workflow.folder.new')" @click="manage($event, { kind: 'new' })"><BIcon name="folderPlus" :size="18" /></BPressButton>
      <BFileButton label="워크플로 파일 고르기" :accept="ACCEPT" multiple :busy="busy.is('import')" @pick="take" @reject="reject"><BIcon name="upload" :size="18" />올리기</BFileButton>
    </header>

    <div class="tools">
      <BSearch v-if="state.workflows.length > SEARCH_FROM" v-model="query" label="워크플로 검색" placeholder="이름이나 폴더로 찾기" />
      <BError :text="problem || (state.offline ? '' : state.error)" />
    </div>

    <BBentoGrid animate :still="searching">
      <p v-if="searching && !folders.length" class="b-meta span none" role="status">'{{ query.trim() }}' 검색 결과가 없어요.</p>
      <BSkeleton v-if="!state.libraryLoaded && !state.offline" class="span" :label="t('workflow.list.loading')" :rows="6" />
      <BEmpty v-else-if="!state.workflows.length && !state.offline" class="span" icon="workflow" title="워크플로가 아직 없어요">ComfyUI에서 저장하면 여기에 자동으로 나타나요. JSON · PNG · WebP 파일을 올리거나 이 화면에 끌어 놓아도 돼요.</BEmpty>
      <BFolderShelf v-if="shelf.length" v-model="open" :folders="shelf">
        <template #default="{ dir }">
          <BListGroup animate :title="dir" icon="folder" :count="itemsOf(dir).length">
            <template #actions>
              <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: dir })" @click="manage($event, { kind: 'folder', dir })"><BIcon name="more" :size="18" /></BPressButton>
            </template>
            <BListRow v-for="w in itemsOf(dir)" :key="w.id" :title="w.name" :meta="meta(w)" :icon="workflowKind(w.name).icon" @select="emit('open', w.id)">
              <template #actions>
                <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: w.name })" @click="manage($event, { kind: 'file', workflow: w })"><BIcon name="more" :size="18" /></BPressButton>
              </template>
            </BListRow>
          </BListGroup>
        </template>
      </BFolderShelf>
      <BListGroup v-for="[dir, items] in top" :key="`/${dir}`" animate class="span" :title="dir || '최상위'" icon="folder" :count="items.length">
        <template v-if="dir" #actions>
          <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: dir })" @click="manage($event, { kind: 'folder', dir })"><BIcon name="more" :size="18" /></BPressButton>
        </template>
        <BListRow v-for="w in items" :key="w.id" :title="w.name" :meta="meta(w)" :icon="workflowKind(w.name).icon" @select="emit('open', w.id)">
          <template #actions>
            <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: w.name })" @click="manage($event, { kind: 'file', workflow: w })"><BIcon name="more" :size="18" /></BPressButton>
          </template>
        </BListRow>
      </BListGroup>
    </BBentoGrid>

    <WorkflowManager v-model:target="managing" :anchor="anchor" />
    <Transition name="v-rise">
      <div v-if="over" class="drop-hint" aria-hidden="true"><BIcon name="upload" :size="28" />놓으면 가져와요</div>
    </Transition>
  </section>
</template>
<style scoped>
/* 제목이 글자 단위로 쪼개지지 않게: 모자라면 버튼이 다음 줄로. */
.head .grow{flex:1 0 auto}
@media (max-width:360px){.head .grow{flex-basis:100%}.head>:nth-last-child(2){margin-right:auto}}
.tools{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:0 0 16px}
.tools:not(:has(*)){display:none}
.tools p{margin:0;display:flex;align-items:center;gap:6px}
.span{grid-column:1/-1}
.none{padding:8px 2px}
.over{outline:2px dashed var(--tint);outline-offset:-8px;border-radius:var(--r-control)}
.drop-hint{position:fixed;inset:auto 0 50% 0;margin:auto;width:max-content;display:flex;align-items:center;gap:10px;padding:14px 20px;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);font-weight:600;pointer-events:none}
</style>
