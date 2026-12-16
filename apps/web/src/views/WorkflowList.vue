<script setup lang="ts">
import type { WorkflowDto } from '@bitten/contracts';
import {
  BBentoGrid,
  BEmpty,
  BError,
  BFileButton,
  BFolderShelf,
  BIcon,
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
import WorkflowFolder from './WorkflowFolder.vue';
import WorkflowManager from './WorkflowManager.vue';

/** WF-002 */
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
const split = computed(() => {
  const top: typeof folders.value = [];
  const byDir = new Map<string, WorkflowDto[]>();
  for (const [dir, items] of folders.value) {
    if (searching.value || !dir) top.push([dir, items]);
    else byDir.set(dir, items);
  }
  return { top, byDir };
});
const top = computed(() => split.value.top);
const byDir = computed(() => split.value.byDir);
const shelf = computed(() => [...byDir.value].map(([dir, items]) => ({ dir, count: items.length })));
const picked = usePersisted('bitten.workflow.open', '');
const open = computed({
  get: () => (byDir.value.has(picked.value) ? picked.value : ''),
  set: (dir: string) => {
    picked.value = dir;
  },
});

const tag = computed(() => engineTags(state.workflows, engineLabels.value));
const meta = (w: WorkflowDto) =>
  [workflowKind(w.name).label, since(w.modified), tag.value(w.engine)].filter(Boolean).join(' · ');

const managing = ref<ManageTarget>();
const anchor = ref<HTMLElement>();
function manage(e: MouseEvent, target: ManageTarget) {
  anchor.value = e.currentTarget as HTMLElement;
  managing.value = target;
}

const fits = (f: File) => ACCEPT.split(',').some((x) => f.name.toLowerCase().endsWith(x));
function reject(names: string[]) {
  problem.value = t('workflow.import.notWorkflow', { names: names.join(', '), accept: ACCEPT });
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
      <h1 class="b-tab-title">{{ t('workflow.list.title') }}</h1>
      <span class="grow" />
      <BPressButton shape="round" :label="t('workflow.list.refresh')" :loading="busy.is('refresh')" @click="busy.during('refresh', bitten.loadLibrary)"><BIcon name="redo" :size="18" /></BPressButton>
      <BPressButton v-if="state.workflows.length" shape="round" :label="t('workflow.folder.new')" @click="manage($event, { kind: 'new' })"><BIcon name="folderPlus" :size="18" /></BPressButton>
      <BFileButton :label="t('workflow.import.pick')" :accept="ACCEPT" multiple :busy="busy.is('import')" @pick="take" @reject="reject"><BIcon name="upload" :size="18" />{{ t('workflow.import.upload') }}</BFileButton>
    </header>

    <div class="tools">
      <BSearch v-if="state.workflows.length > SEARCH_FROM" v-model="query" :label="t('workflow.list.search')" :placeholder="t('workflow.list.searchPlaceholder')" />
      <BError :text="problem || (state.offline ? '' : state.error)" />
    </div>

    <BBentoGrid animate :still="searching">
      <p v-if="searching && !folders.length" class="b-meta span none" role="status">{{ t('official.list.none', { query: query.trim() }) }}</p>
      <BSkeleton v-if="!state.libraryLoaded && !state.offline" class="span" :label="t('workflow.list.loading')" :rows="6" />
      <BEmpty v-else-if="!state.workflows.length && !state.offline" class="span" icon="workflow" :title="t('workflow.list.emptyTitle')">{{ t('workflow.list.emptyBody') }}</BEmpty>
      <BFolderShelf v-if="shelf.length" v-model="open" :folders="shelf">
        <template #default="{ dir }">
          <WorkflowFolder :dir="dir" :items="byDir.get(dir) ?? []" :meta="meta" @open="emit('open', $event)" @manage="manage" />
        </template>
      </BFolderShelf>
      <WorkflowFolder v-for="[dir, items] in top" :key="`/${dir}`" class="span" :dir="dir" :items="items" :meta="meta" @open="emit('open', $event)" @manage="manage" />
    </BBentoGrid>

    <WorkflowManager v-model:target="managing" :anchor="anchor" />
    <Transition name="v-rise">
      <div v-if="over" class="drop-hint" aria-hidden="true"><BIcon name="upload" :size="28" />{{ t('workflow.list.drop') }}</div>
    </Transition>
  </section>
</template>
<style scoped>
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
