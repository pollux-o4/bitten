<script setup lang="ts">
import type { WorkflowDto } from '@bitten/contracts';
import { BModalSheet, t } from '@bitten/ui';
import WorkflowFileForm from './WorkflowFileForm.vue';

/** WF-002 워크플로 파일 관리 시트(이름·폴더·복제·삭제): 목록의 ⋯와 상세 머리의 ⋯가 같은 시트를 연다. 결과가 나면 닫고 알린다. */
defineProps<{ workflow: Pick<WorkflowDto, 'id' | 'name' | 'path'>; anchor?: HTMLElement | undefined }>();
const emit = defineEmits<{ close: []; opened: [id: string]; removed: [] }>();
</script>
<template>
  <BModalSheet fit :anchor="anchor" :title="workflow.name" :close-label="t('workflow.sheet.close')" @close="emit('close')">
    <WorkflowFileForm :workflow="workflow" @opened="emit('close'); emit('opened', $event)" @removed="emit('close'); emit('removed')" />
  </BModalSheet>
</template>
