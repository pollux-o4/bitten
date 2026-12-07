<script setup lang="ts">
import { BBentoGrid, BFileDrop, BIcon, BPressButton, BTile, BWell } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { changedValues, initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import FoldList from './FoldList.vue';
import OptionField from './OptionField.vue';
import WorkflowGraph from './WorkflowGraph.vue';

/**
 * WF-002: 워크플로 탭. 원본은 엔진의 workflows/ 폴더(ComfyUI와 같은 자리).
 * 들이는 길: ComfyUI에서 저장 · 끌어 놓기 · 올리기. 배선과 저장 값은 ComfyUI 편집기에서, 여기서는 이번 실행 값만 바꾼다.
 */
const emit = defineEmits<{ promoted: [customId: string] }>();
const { state, details, detail, importWorkflow, patchWorkflow, runWorkflow, createCustom, loadLibrary } = useBitten();
const ACCEPT = '.json,.png,.webp';
const openId = ref('');
const values = ref<Record<string, unknown>>({});
const busy = ref(false);
const importing = ref(false);
const rename = ref('');
const notice = ref('');
const over = ref(false);

const open = computed(() => details.get(openId.value));
const options = computed(() => open.value?.options ?? []);
/** 폴더(ComfyUI 사이드바와 같은 구분)별 묶음. 최상위는 ''. */
const folders = computed(() => {
  const map = new Map<string, typeof state.workflows>();
  for (const w of state.workflows) {
    const dir = w.path.includes('/') ? w.path.slice(0, w.path.lastIndexOf('/')) : '';
    map.set(dir, [...(map.get(dir) ?? []), w]);
  }
  return [...map].sort(([a], [b]) => a.localeCompare(b));
});

async function show(id: string) {
  const d = await detail(id);
  if (!d) return;
  openId.value = id;
  rename.value = d.name;
  values.value = initialValues(d.options);
}
async function take(files: File[]) {
  importing.value = true;
  notice.value = '';
  let last: string | undefined;
  for (const f of files) last = (await importWorkflow(f))?.id ?? last;
  importing.value = false;
  if (files.length === 1 && last) await show(last);
}
function reject(names: string[]) {
  notice.value = `워크플로 파일이 아니에요: ${names.join(', ')} (${ACCEPT})`;
}
function drop(e: DragEvent) {
  over.value = false;
  const files = [...(e.dataTransfer?.files ?? [])];
  const ok = files.filter((f) => ACCEPT.split(',').some((x) => f.name.toLowerCase().endsWith(x)));
  if (ok.length) void take(ok);
  if (ok.length < files.length) reject(files.filter((f) => !ok.includes(f)).map((f) => f.name));
}
async function saveName() {
  const name = rename.value.trim();
  if (!open.value || !name || name === open.value.name) return;
  const d = await patchWorkflow(open.value.id, { name });
  if (d) openId.value = d.id;
}
async function run() {
  busy.value = true;
  await runWorkflow(openId.value, { values: changedValues(values.value, options.value) });
  busy.value = false;
}
async function promote() {
  const c = open.value && (await createCustom({ workflow: open.value.id, name: open.value.name }));
  if (c) emit('promoted', c.id);
}
function sync() {
  if (!openId.value && document.visibilityState === 'visible') void loadLibrary();
}
onMounted(() => {
  window.addEventListener('focus', sync);
  document.addEventListener('visibilitychange', sync);
});
onUnmounted(() => {
  window.removeEventListener('focus', sync);
  document.removeEventListener('visibilitychange', sync);
});
</script>
<template>
  <section class="view" :class="{ over }" @dragover.prevent="over = !open" @dragleave.self="over = false" @drop.prevent="drop">
    <header class="head">
      <h1>{{ open ? open.name : '워크플로' }}</h1>
      <BPressButton v-if="open" variant="secondary" @click="openId = ''">목록</BPressButton>
      <BPressButton v-else variant="secondary" @click="loadLibrary">새로고침</BPressButton>
    </header>

    <BBentoGrid v-if="open">
      <BTile :span="4" label="그래프"><WorkflowGraph :groups="open.groups" /></BTile>
      <BTile :span="4" label="이번 실행 값">
        <form class="b-form" @submit.prevent="run">
          <p v-if="open.notes.length" class="b-meta" role="note">
            <BIcon name="alert" :size="16" />ComfyUI 확장 값 {{ open.notes.length }}개는 여기서 실행할 때 빠져요: {{ open.notes.join(' · ') }}
          </p>
          <FoldList v-slot="{ item }" :items="options" noun="옵션">
            <OptionField v-model="values[item.key]" :option="item" />
          </FoldList>
          <div class="b-row">
            <BPressButton variant="secondary" type="button" @click="promote">커스텀으로</BPressButton>
            <BPressButton variant="primary" type="submit" class="b-go" :loading="busy">실행</BPressButton>
          </div>
          <p v-if="state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ state.error }}</p>
        </form>
      </BTile>
      <BTile :span="4" label="파일">
        <form class="b-form" @submit.prevent="saveName">
          <BWell v-model="rename" label="이름" :rows="1" />
          <div class="b-row">
            <BPressButton variant="secondary" type="submit" :disabled="!rename.trim() || rename.trim() === open.name">이름 바꾸기</BPressButton>
          </div>
          <p class="b-meta">{{ open.engine }} · workflows/{{ open.path }} — 배선과 저장 값은 ComfyUI 편집기에서 바꿔요.</p>
        </form>
      </BTile>
    </BBentoGrid>

    <BBentoGrid v-else>
      <template v-for="[dir, items] in folders" :key="dir">
        <h2 v-if="dir" class="folder">{{ dir }}</h2>
        <BTile v-for="w in items" :key="w.id" :span="2" interactive @select="show(w.id)">
          <b>{{ w.name }}</b>
          <p class="b-meta">노드 {{ w.nodes }}개 · {{ w.engine }}</p>
        </BTile>
      </template>
      <BTile :span="4" label="추가하기">
        <div class="add-stack">
          <BFileDrop label="워크플로 올리기" :accept="ACCEPT" hint="JSON · PNG · WebP 파일을 탭하거나 끌어 놓기" :busy="importing" @pick="take" @reject="reject" />
          <p v-if="notice || (!state.offline && state.error)" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ notice || state.error }}</p>
          <p v-if="!folders.length && !state.offline" class="b-meta">ComfyUI에서 저장한 워크플로가 여기에 나타나요.</p>
        </div>
      </BTile>
    </BBentoGrid>
  </section>
</template>
<style scoped>
.folder{grid-column:1/-1;margin:18px 2px 0;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight);color:var(--ink)}
.add-stack{display:flex;flex-direction:column;gap:10px;margin-top:8px}
.over{outline:2px dashed var(--accent);outline-offset:-8px;border-radius:var(--r-control)}
</style>
