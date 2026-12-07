<script setup lang="ts">
import { BBentoGrid, BIcon, BPressButton, BTile, BWell } from '@bitten/ui';
import { computed, ref } from 'vue';
import { changedValues, initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import FoldList from './FoldList.vue';
import OptionField from './OptionField.vue';
import WorkflowGraph from './WorkflowGraph.vue';

/** WF-002: 워크플로 보관·보기·실행. 원본은 ComfyUI API 그래프 그대로. 배선은 ComfyUI 에디터에서. */
const emit = defineEmits<{ promoted: [customId: string] }>();
const { state, details, detail, importWorkflow, patchWorkflow, runWorkflow, createCustom } = useBitten();
const openId = ref('');
const values = ref<Record<string, unknown>>({});
const busy = ref(false);
const name = ref('');
const json = ref('');
const importError = ref('');

const open = computed(() => details.get(openId.value));
const options = computed(() => open.value?.options ?? []);
const changed = computed(() => changedValues(values.value, options.value));
const dirty = computed(() => Object.keys(changed.value).length > 0);

async function show(id: string) {
  const d = await detail(id);
  if (!d) return;
  openId.value = id;
  values.value = initialValues(d.options);
}
async function importIt() {
  importError.value = '';
  let graph: Record<string, unknown>;
  try {
    graph = JSON.parse(json.value);
  } catch {
    importError.value = 'JSON을 읽을 수 없어요';
    return;
  }
  const d = await importWorkflow({ name: name.value.trim() || '새 워크플로', graph });
  if (!d) return;
  json.value = '';
  name.value = '';
  await show(d.id);
}
async function save() {
  if (dirty.value) await patchWorkflow(openId.value, { values: changed.value });
}
async function run() {
  busy.value = true;
  await save();
  await runWorkflow(openId.value, {});
  busy.value = false;
}
async function promote() {
  const c = open.value && (await createCustom({ workflow: open.value.id, name: open.value.name }));
  if (c) emit('promoted', c.id);
}
</script>
<template>
  <section class="view">
    <header class="head">
      <h1>{{ open ? open.name : '워크플로' }}</h1>
      <BPressButton v-if="open" variant="secondary" @click="openId = ''">목록</BPressButton>
    </header>

    <BBentoGrid v-if="open">
      <BTile :span="4" label="그래프"><WorkflowGraph :groups="open.groups" /></BTile>
      <BTile :span="4" label="세부 설정">
        <form class="b-form" @submit.prevent="run">
          <FoldList v-slot="{ item }" :items="options" noun="옵션">
            <OptionField v-model="values[item.key]" :option="item" />
          </FoldList>
          <div class="b-row">
            <BPressButton variant="secondary" type="button" @click="promote">커스텀으로</BPressButton>
            <BPressButton variant="secondary" type="button" :disabled="!dirty" @click="save">저장</BPressButton>
            <BPressButton variant="primary" type="submit" class="b-go" :loading="busy">실행</BPressButton>
          </div>
          <p v-if="state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ state.error }}</p>
        </form>
      </BTile>
    </BBentoGrid>

    <BBentoGrid v-else>
      <BTile v-for="w in state.workflows" :key="w.id" :span="2" interactive @select="show(w.id)">
        <b>{{ w.name }}</b>
        <p class="b-meta">노드 {{ w.nodes }}개</p>
      </BTile>
      <BTile :span="4" label="가져오기">
        <form class="b-form" @submit.prevent="importIt">
          <BWell v-model="name" label="워크플로 이름" :rows="1" placeholder="이름" />
          <BWell v-model="json" label="API 형식 JSON" :rows="4" placeholder="ComfyUI → 내보내기(API) JSON을 붙여 넣어 주세요" />
          <div class="b-row">
            <BPressButton variant="primary" type="submit" class="b-go" :disabled="!json.trim()">가져오기</BPressButton>
          </div>
          <p v-if="importError || state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ importError || state.error }}</p>
          <p class="b-meta">에이전트는 <code>pnpm bitten workflow import &lt;file.json&gt;</code>로 같은 일을 해요.</p>
        </form>
      </BTile>
    </BBentoGrid>
  </section>
</template>
