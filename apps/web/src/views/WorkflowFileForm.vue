<script setup lang="ts">
import type { WorkflowDto } from '@bitten/contracts';
import { BCombo, BConfirm, BError, BIcon, BPressButton, BWell, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { useAction } from '../lib/action';
import { useBitten } from '../lib/store';
import { notify, undoWith } from '../lib/toast';
import { dirOf, foldersOf } from '../lib/workflowLibrary';

/**
 * WF-002 파일 관리 폼(상세는 타일, 목록은 시트에 담는다): 이름·폴더 바꾸기, 복제, 삭제(확인 후). 결과는 토스트로 알리고(이름·폴더는 되돌리기 포함), 결과 워크플로는 opened, 지우면 removed로 알린다.
 * 폴더는 타이핑 대신 있는 폴더에서 고른다(인식 > 회상, 오타로 폴더가 갈라지지 않게). 없으면 "새 폴더"로 이름을 적는다.
 */
const props = defineProps<{ workflow: Pick<WorkflowDto, 'id' | 'name' | 'path'> }>();
const emit = defineEmits<{ opened: [id: string]; removed: [] }>();
const bitten = useBitten();
const action = useAction<'save' | 'copy' | 'delete'>();

const name = ref('');
const folder = ref('');
const confirming = ref(false);
/** 새 폴더 이름을 적는 중인지. 고르기와 만들기를 한 칸에 섞지 않는다. */
const creating = ref(false);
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

async function save() {
  if (!changed.value) return;
  const { id, name: was, path } = props.workflow;
  const done = await action.run('save', () =>
    bitten.patchWorkflow(id, { name: name.value.trim(), folder: folder.value.trim() }),
  );
  if (!done) return;
  notify({
    message: t('workflow.file.saved', { name: done.value.name }),
    undo: undoWith(async () => {
      const back = await bitten.patchWorkflow(done.value.id, { name: was, folder: dirOf(path) });
      if (back.ok) emit('opened', back.value.id);
      return back;
    }),
  });
  emit('opened', done.value.id);
}
async function duplicate() {
  const done = await action.run('copy', () => bitten.duplicateWorkflow(props.workflow.id));
  if (!done) return;
  notify({ message: t('workflow.file.copied', { name: done.value.name }) });
  emit('opened', done.value.id);
}
async function remove() {
  const { id, name: was } = props.workflow;
  const done = await action.run('delete', () => bitten.removeWorkflow(id));
  confirming.value = false;
  if (!done) return;
  notify({ message: t('workflow.file.removed', { name: was }) });
  emit('removed');
}
</script>
<template>
    <form class="b-form" @submit.prevent="save">
      <div class="fields">
        <label class="field"><span class="b-meta">{{ t('workflow.file.name') }}</span><BWell v-model="name" :label="t('workflow.file.name')" :rows="1" @enter="save" /></label>
        <div class="field">
          <span class="b-meta">{{ t('workflow.file.folder') }}</span>
          <BWell v-if="creating" v-model="folder" :label="t('workflow.file.newFolder')" :rows="1" :placeholder="t('workflow.file.newFolderHint')" @enter="save" />
          <BCombo v-else v-model="picked" :label="t('workflow.file.folder')" :options="picks" />
          <BPressButton variant="plain" type="button" class="new" @click="toggleCreate">{{ t(creating ? 'workflow.file.pickFolder' : 'workflow.file.addFolder') }}</BPressButton>
        </div>
      </div>
      <div class="b-row">
        <BPressButton variant="secondary" type="submit" :disabled="!changed" :loading="action.is('save')">{{ t('workflow.file.save') }}</BPressButton>
        <BPressButton variant="secondary" type="button" :loading="action.is('copy')" @click="duplicate"><BIcon name="copy" :size="18" />{{ t('workflow.file.copy') }}</BPressButton>
        <BPressButton variant="danger" type="button" @click="confirming = true"><BIcon name="trash" :size="18" />{{ t('workflow.file.remove') }}</BPressButton>
      </div>
      <BError :text="action.error.value" />
    </form>
  <!-- 되돌릴 수 없는 동작은 앱 어디서나 같은 확인 시트(휴지통 비우기와 같은 BConfirm). -->
  <Transition name="v-sheet">
    <BConfirm v-if="confirming" :title="t('workflow.file.confirm', { name: workflow.name })" :body="t('workflow.file.confirmBody')"
      :action="t('workflow.file.confirmAction')" :cancel="t('common.action.cancel')" :busy="action.is('delete')" @confirm="remove" @cancel="confirming = false" />
  </Transition>
</template>
<style scoped>
.fields{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));align-items:start}
.field{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
.field .b-meta{margin:0}
.new{justify-self:start;margin-left:-18px}
</style>
