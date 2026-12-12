<script setup lang="ts">
import type { WorkflowDto } from '@bitten/contracts';
import { BIcon, BListGroup, BListRow, BPressButton, t } from '@bitten/ui';
import { workflowKind } from '../lib/workflowKind';
import type { ManageTarget } from '../lib/workflowLibrary';

/** 폴더 하나의 워크플로 목록 묶음. 선반에 펼친 폴더와 최상위·찾기 결과가 같은 모양을 쓴다. 이름 있는 폴더만 ⋯ 관리. */
defineProps<{ dir: string; items: readonly WorkflowDto[]; meta: (w: WorkflowDto) => string }>();
defineEmits<{ open: [id: string]; manage: [e: MouseEvent, target: ManageTarget] }>();
</script>
<template>
  <BListGroup animate :title="dir || t('workflow.file.top')" icon="folder" :count="items.length">
    <template v-if="dir" #actions>
      <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: dir })" @click="$emit('manage', $event, { kind: 'folder', dir })"><BIcon name="more" :size="18" /></BPressButton>
    </template>
    <BListRow v-for="w in items" :key="w.id" :title="w.name" :meta="meta(w)" :icon="workflowKind(w.name).icon" @select="$emit('open', w.id)">
      <template #actions>
        <BPressButton variant="plain" shape="round" :label="t('workflow.file.manage', { name: w.name })" @click="$emit('manage', $event, { kind: 'file', workflow: w })"><BIcon name="more" :size="18" /></BPressButton>
      </template>
    </BListRow>
  </BListGroup>
</template>
