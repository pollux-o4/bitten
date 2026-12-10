<script setup lang="ts">
import type { WorkflowDto } from '@bitten/contracts';
import { BCombo, BConfirm, BIcon, BPressButton, BTile, BWell, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { useBusy } from '../lib/busy';
import { useBitten } from '../lib/store';
import { dirOf, foldersOf } from '../lib/workflowLibrary';

/**
 * WF-002 파일 관리: 이름·폴더 바꾸기, 복제, 삭제(확인 후). 결과 워크플로는 opened, 지우면 removed로 알린다.
 * 폴더는 타이핑 대신 있는 폴더에서 고른다(인식 > 회상, 오타로 폴더가 갈라지지 않게). 없으면 "새 폴더"로 이름을 적는다.
 */
const props = defineProps<{ workflow: Pick<WorkflowDto, 'id' | 'name' | 'path'> }>();
const emit = defineEmits<{ opened: [id: string]; removed: [name: string] }>();
const bitten = useBitten();
const busy = useBusy<'save' | 'copy' | 'delete'>();

const name = ref('');
const folder = ref('');
const confirming = ref(false);
/** 새 폴더 이름을 적는 중인지. 고르기와 만들기를 한 칸에 섞지 않는다. */
const creating = ref(false);
/** 이 타일의 동작이 실패했는지. 오류는 누른 버튼 바로 옆에 보여야 고칠 수 있다(같은 이름 있음, 잘못된 폴더 등). */
const failed = ref(false);
watch([name, folder], () => {
  failed.value = false;
});
/** BCombo는 빈 값을 보일 수 없고 /를 폴더 구분으로 읽어서 최상위를 이 이름으로 보인다(화면 전용, 저장할 때 ''로 바꾼다). */
const TOP = t('workflow.file.top');
watch(
  () => props.workflow,
  (w) => {
    name.value = w.name;
    folder.value = dirOf(w.path);
    confirming.value = false;
    creating.value = false;
  },
  { immediate: true },
);
const folders = computed(() => foldersOf(bitten.state.workflows));
const picks = computed(() => [TOP, ...folders.value]);
const picked = computed({
  get: () => folder.value.trim() || TOP,
  set: (v: string) => {
    folder.value = v === TOP ? '' : v;
  },
});
function toggleCreate() {
  creating.value = !creating.value;
  if (!creating.value) folder.value = dirOf(props.workflow.path);
  else folder.value = '';
}
const changed = computed(
  () =>
    !!name.value.trim() &&
    // 새 폴더 칸이 비었으면 '최상위로 옮기기'가 아니라 아직 안 적은 것이다.
    !(creating.value && !folder.value.trim()) &&
    (name.value.trim() !== props.workflow.name || folder.value.trim() !== dirOf(props.workflow.path)),
);

/** 결과 워크플로가 있으면 그것을 연다(저장·복제 공통). */
async function then(key: 'save' | 'copy', task: () => Promise<{ id: string } | undefined>) {
  failed.value = false;
  const d = await busy.during(key, task);
  if (d) emit('opened', d.id);
  else failed.value = true;
}
const save = () =>
  changed.value &&
  then('save', () => bitten.patchWorkflow(props.workflow.id, { name: name.value.trim(), folder: folder.value.trim() }));
const duplicate = () => then('copy', () => bitten.duplicateWorkflow(props.workflow.id));
async function remove() {
  const { id, name: was } = props.workflow;
  failed.value = false;
  if (await busy.during('delete', () => bitten.removeWorkflow(id))) emit('removed', was);
  else {
    confirming.value = false;
    failed.value = true;
  }
}
</script>
<template>
  <BTile :span="4" :label="t('workflow.file.title')">
    <form class="b-form" @submit.prevent="save">
      <div class="fields">
        <label class="field"><span class="b-meta">{{ t('workflow.file.name') }}</span><BWell v-model="name" :label="t('workflow.file.name')" :rows="1" /></label>
        <div class="field">
          <span class="b-meta">{{ t('workflow.file.folder') }}</span>
          <BWell v-if="creating" v-model="folder" :label="t('workflow.file.newFolder')" :rows="1" :placeholder="t('workflow.file.newFolderHint')" />
          <BCombo v-else v-model="picked" :label="t('workflow.file.folder')" :options="picks" />
          <BPressButton variant="plain" type="button" class="new" @click="toggleCreate">{{ t(creating ? 'workflow.file.pickFolder' : 'workflow.file.addFolder') }}</BPressButton>
        </div>
      </div>
      <div class="b-row">
        <BPressButton variant="secondary" type="submit" :disabled="!changed" :loading="busy.is('save')">{{ t('workflow.file.save') }}</BPressButton>
        <BPressButton variant="secondary" type="button" :loading="busy.is('copy')" @click="duplicate"><BIcon name="copy" :size="18" />{{ t('workflow.file.copy') }}</BPressButton>
        <BPressButton variant="danger" type="button" @click="confirming = true"><BIcon name="trash" :size="18" />{{ t('workflow.file.remove') }}</BPressButton>
      </div>
      <p v-if="failed && bitten.state.error" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ bitten.state.error }}</p>
    </form>
  </BTile>
  <!-- 되돌릴 수 없는 동작은 앱 어디서나 같은 확인 시트(휴지통 비우기와 같은 BConfirm). -->
  <Transition name="v-rise">
    <BConfirm v-if="confirming" :title="t('workflow.file.confirm', { name: workflow.name })" :body="t('workflow.file.confirmBody')"
      :action="t('workflow.file.confirmAction')" :cancel="t('common.action.cancel')" :busy="busy.is('delete')" @confirm="remove" @cancel="confirming = false" />
  </Transition>
</template>
<style scoped>
.fields{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));align-items:start}
.field{display:grid;gap:4px}
.field .b-meta{margin:0}
.new{justify-self:start}
</style>
