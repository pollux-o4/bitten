<script setup lang="ts">
import type { ManageTarget } from '../lib/workflowLibrary';
import WorkflowFileSheet from './WorkflowFileSheet.vue';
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
    <WorkflowFileSheet v-if="target?.kind === 'file'" :anchor="anchor" :workflow="target.workflow" @close="close" />
    <WorkflowFolderSheet v-else-if="target?.kind === 'folder'" :anchor="anchor" :dir="target.dir" @close="close" />
    <WorkflowNewFolder v-else-if="target" :anchor="anchor" @close="close" />
  </Transition>
</template>
