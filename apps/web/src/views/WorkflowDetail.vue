<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BBentoGrid, BIcon, BPressButton, BTile } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { changedValues, initialValues } from '../lib/options';
import { useBitten } from '../lib/store';
import { workflowKind } from '../lib/workflowKind';
import { widgetsByNode } from '../lib/workflowLibrary';
import { sectionsOf } from '../lib/workflowSections';
import WorkflowFileTile from './WorkflowFileTile.vue';
import WorkflowGraph from './WorkflowGraph.vue';
import WorkflowMap from './WorkflowMap.vue';
import WorkflowValues from './WorkflowValues.vue';

/** WF-002 상세: 그래프 지도 · 이번 실행 값 · 파일. 배선과 저장 값은 ComfyUI 편집기에서, 여기서는 이번 실행 값만 바꾼다. */
const props = defineProps<{ workflow: WorkflowDetailDto }>();
const emit = defineEmits<{ back: []; opened: [id: string]; removed: [name: string]; promoted: [customId: string] }>();
const bitten = useBitten();
const busy = useBusy<'run'>();

const values = ref<Record<string, unknown>>({});
const focus = ref('');
const hover = ref('');
watch(
  () => props.workflow,
  (w) => {
    values.value = initialValues(w.options);
    focus.value = '';
  },
  { immediate: true },
);
const widgets = computed(() => widgetsByNode(props.workflow.options, values.value));
/** 값 칸 배치(옵션·배치가 바뀔 때만 다시 계산). 지도의 노드 고르기 ↔ 값 칸 강조는 focus·hover 둘로 잇는다. */
const sections = computed(() => sectionsOf(props.workflow.options, props.workflow.layout));
const titles = computed(() => new Map(props.workflow.layout?.nodes.map((n) => [n.id, n.title])));
/** 같은 노드를 다시 눌러도 다시 데려가도록 한 번 비운다. */
async function select(id: string) {
  focus.value = '';
  await nextTick();
  focus.value = id;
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

    <BBentoGrid>
      <BTile :span="4" label="그래프">
        <WorkflowMap v-if="workflow.layout" :layout="workflow.layout" :widgets="widgets" :focus="focus" :hover="hover" @select="select" />
        <WorkflowGraph v-else :groups="workflow.groups" />
        <p class="b-meta">ComfyUI 편집기와 같은 배치예요. 배선은 ComfyUI에서 고치면 여기에 바로 반영돼요.</p>
      </BTile>
      <BTile :span="4" label="이번 실행 값">
        <form class="b-form" @submit.prevent="run">
          <p v-if="workflow.notes.length" class="b-meta" role="note">
            <BIcon name="alert" :size="16" />ComfyUI 확장 값 {{ workflow.notes.length }}개는 여기서 실행할 때 빠져요: {{ workflow.notes.join(' · ') }}
          </p>
          <WorkflowValues v-model="values" v-model:focus="focus" v-model:hover="hover" :sections="sections" :titles="titles" />
          <div class="b-row">
            <BPressButton variant="secondary" type="button" @click="promote">커스텀으로</BPressButton>
            <BPressButton variant="primary" type="submit" class="b-go" :loading="busy.is('run')">실행</BPressButton>
          </div>
          <p v-if="bitten.state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ bitten.state.error }}</p>
        </form>
      </BTile>
      <WorkflowFileTile :workflow="workflow" @opened="emit('opened', $event)" @removed="emit('removed', $event)" />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.head{display:flex;align-items:center;gap:10px}
.title{flex:1;min-width:0}
.title h1{margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.title .b-meta{margin:2px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.back{transform:rotate(180deg)}
</style>
