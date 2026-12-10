<script setup lang="ts">
import { BModalSheet, t } from '@bitten/ui';
import type { ManageTarget } from '../lib/workflowLibrary';
import WorkflowFileForm from './WorkflowFileForm.vue';
import WorkflowFolderSheet from './WorkflowFolderSheet.vue';
import WorkflowNewFolder from './WorkflowNewFolder.vue';

/** WF-002 목록의 관리 시트 하나(워크플로 · 폴더 · 새 폴더). 끝나면 스스로 닫고 결과 문구를 done으로 알린다. */
const target = defineModel<ManageTarget | undefined>('target');
const emit = defineEmits<{ done: [notice: string] }>();
const close = () => {
  target.value = undefined;
};
function done(notice: string) {
  close();
  emit('done', notice);
}
</script>
<template>
  <Transition name="v-sheet">
    <BModalSheet v-if="target?.kind === 'file'" :title="target.workflow.name" :close-label="t('workflow.sheet.close')" @close="close">
      <WorkflowFileForm :workflow="target.workflow" @opened="(_, name) => done(t('workflow.file.saved', { name }))" @removed="done(t('workflow.file.removed', { name: $event }))" />
    </BModalSheet>
    <WorkflowFolderSheet v-else-if="target?.kind === 'folder'" :dir="target.dir" @close="close" @done="done" />
    <WorkflowNewFolder v-else-if="target" @close="close" @done="done" />
  </Transition>
</template>
