<script setup lang="ts">
import { BConfirm, BError, BIcon, BModalSheet, BPressButton, BWell, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { useAction } from '../lib/action';
import { useBitten } from '../lib/store';
import { notify, undoWith } from '../lib/toast';
import { inFolder } from '../lib/workflowLibrary';

/** WF-002 폴더 관리: 이름 바꾸기·삭제(확인 후). 하위 폴더까지 함께 바뀐다. 결과는 토스트로 알리고 닫는다. */
const props = defineProps<{ dir: string; anchor?: HTMLElement | undefined }>();
const emit = defineEmits<{ close: [] }>();
const bitten = useBitten();
const action = useAction<'save' | 'delete'>();
const name = ref(props.dir);
const confirming = ref(false);
/** 찾기로 걸러진 줄이 아니라 폴더 전체 개수: 지울 때 실제로 사라지는 수를 알린다. */
const count = computed(() => bitten.state.workflows.filter((w) => inFolder(w.path, props.dir)).length);
const changed = computed(() => !!name.value.trim() && name.value.trim() !== props.dir);

async function save() {
  if (!changed.value) return;
  const to = name.value.trim();
  const from = props.dir;
  // 이미 있던 폴더에 합쳐졌다면 원래 것과 섞여 되돌릴 수 없다.
  const merged = bitten.state.workflows.some((w) => inFolder(w.path, to));
  if (!(await action.run('save', () => bitten.renameWorkflowFolder({ from, to })))) return;
  notify({
    message: t('workflow.folder.renamed', { name: to }),
    ...(merged ? {} : { undo: undoWith(() => bitten.renameWorkflowFolder({ from: to, to: from })) }),
  });
  emit('close');
}
async function remove() {
  const done = await action.run('delete', () => bitten.removeWorkflowFolder(props.dir));
  confirming.value = false;
  if (!done) return;
  notify({ message: t('workflow.folder.removed', { name: props.dir }) });
  emit('close');
}
</script>
<template>
  <BModalSheet fit :anchor="anchor" :title="t('workflow.folder.title')" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <form class="b-form" @submit.prevent="save">
      <BWell v-model="name" :label="t('workflow.folder.name')" :rows="1" @enter="save" />
      <div class="b-row">
        <BPressButton variant="secondary" type="submit" :disabled="!changed" :loading="action.is('save')">{{ t('workflow.folder.rename') }}</BPressButton>
        <BPressButton variant="danger" type="button" @click="confirming = true"><BIcon name="trash" :size="18" />{{ t('workflow.file.remove') }}</BPressButton>
      </div>
      <BError :text="action.error.value" />
    </form>
    <Transition name="v-sheet">
      <BConfirm v-if="confirming" :title="t('workflow.folder.confirm', { name: dir, count })" :body="t('workflow.file.confirmBody')"
        :action="t('workflow.file.confirmAction')" :cancel="t('common.action.cancel')" :busy="action.is('delete')" @confirm="remove" @cancel="confirming = false" />
    </Transition>
  </BModalSheet>
</template>
