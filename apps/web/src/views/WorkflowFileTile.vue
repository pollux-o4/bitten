<script setup lang="ts">
import type { WorkflowDetailDto } from '@bitten/contracts';
import { BConfirm, BIcon, BPressButton, BTile, BWell } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { useBitten } from '../lib/store';
import { dirOf, foldersOf } from '../lib/workflowLibrary';

/** WF-002 파일 관리: 이름·폴더 바꾸기, 복제, 삭제(확인 후). 결과 워크플로는 opened, 지우면 removed로 알린다. */
const props = defineProps<{ workflow: WorkflowDetailDto }>();
const emit = defineEmits<{ opened: [id: string]; removed: [name: string] }>();
const bitten = useBitten();
const busy = useBusy<'save' | 'copy' | 'delete'>();

const name = ref('');
const folder = ref('');
const confirming = ref(false);
watch(
  () => props.workflow,
  (w) => {
    name.value = w.name;
    folder.value = dirOf(w.path);
    confirming.value = false;
  },
  { immediate: true },
);
const folders = computed(() => foldersOf(bitten.state.workflows));
const changed = computed(
  () =>
    !!name.value.trim() &&
    (name.value.trim() !== props.workflow.name || folder.value.trim() !== dirOf(props.workflow.path)),
);

/** 결과 워크플로가 있으면 그것을 연다(저장·복제 공통). */
async function then(key: 'save' | 'copy', task: () => Promise<{ id: string } | undefined>) {
  const d = await busy.during(key, task);
  if (d) emit('opened', d.id);
}
const save = () =>
  changed.value &&
  then('save', () => bitten.patchWorkflow(props.workflow.id, { name: name.value.trim(), folder: folder.value.trim() }));
const duplicate = () => then('copy', () => bitten.duplicateWorkflow(props.workflow.id));
async function remove() {
  const { id, name: was } = props.workflow;
  if (await busy.during('delete', () => bitten.removeWorkflow(id))) emit('removed', was);
}
</script>
<template>
  <BTile :span="4" label="파일">
    <form class="b-form" @submit.prevent="save">
      <div class="fields">
        <label class="field"><span class="b-meta">이름</span><BWell v-model="name" label="이름" :rows="1" /></label>
        <label class="field"><span class="b-meta">폴더 (비우면 최상위{{ folders.length ? ` · 있는 폴더: ${folders.join(', ')}` : '' }})</span><BWell v-model="folder" label="폴더" :rows="1" placeholder="예: bitten" /></label>
      </div>
      <div class="b-row">
        <BPressButton variant="secondary" type="submit" :disabled="!changed" :loading="busy.is('save')">변경 저장</BPressButton>
        <BPressButton variant="secondary" type="button" :loading="busy.is('copy')" @click="duplicate"><BIcon name="copy" :size="18" />복제</BPressButton>
        <BPressButton variant="danger" type="button" @click="confirming = true"><BIcon name="trash" :size="18" />삭제</BPressButton>
      </div>
    </form>
  </BTile>
  <!-- 되돌릴 수 없는 동작은 앱 어디서나 같은 확인 시트(휴지통 비우기와 같은 BConfirm). -->
  <Transition name="v-rise">
    <BConfirm v-if="confirming" :title="`'${workflow.name}'을 지울까요?`" body="엔진의 workflows 폴더에서 지워요. ComfyUI에서도 사라지고 되돌릴 수 없어요."
      action="지우기" cancel="취소" :busy="busy.is('delete')" @confirm="remove" @cancel="confirming = false" />
  </Transition>
</template>
<style scoped>
.fields{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.field{display:grid;gap:4px}
.field .b-meta{margin:0}
</style>
