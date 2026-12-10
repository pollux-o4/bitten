<script setup lang="ts">
import { BModalSheet, t } from '@bitten/ui';
import type { ManageTarget } from '../lib/workflowLibrary';
import WorkflowFileForm from './WorkflowFileForm.vue';
import WorkflowFolderSheet from './WorkflowFolderSheet.vue';
import WorkflowNewFolder from './WorkflowNewFolder.vue';

/** WF-002 목록의 관리 시트 하나(워크플로 · 폴더 · 새 폴더). 누른 버튼(anchor) 옆에서 열리고, 끝나면 스스로 닫는다. */
defineProps<{ anchor?: HTMLElement | undefined }>();
const target = defineModel<ManageTarget | undefined>('target');
const close = () => {
  target.value = undefined;
};
</script>
<template>
  <Transition name="v-sheet">
    <BModalSheet v-if="target?.kind === 'file'" fit :anchor="anchor" :title="target.workflow.name" :close-label="t('workflow.sheet.close')" @close="close">
      <WorkflowFileForm :workflow="target.workflow" @opened="close" @removed="close" />
    </BModalSheet>
    <WorkflowFolderSheet v-else-if="target?.kind === 'folder'" :anchor="anchor" :dir="target.dir" @close="close" />
    <WorkflowNewFolder v-else-if="target" :anchor="anchor" @close="close" />
  </Transition>
</template>
