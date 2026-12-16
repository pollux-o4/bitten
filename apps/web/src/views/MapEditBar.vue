<script setup lang="ts">
import { BIcon, BPressButton, t } from '@bitten/ui';
import { ref } from 'vue';
import type { useLayoutEditor } from '../lib/layoutEditor';
import { useSurfaceMorph } from '../lib/surfaceMorph';
import ToolButton from './ToolButton.vue';

/** WF-003 */
const props = defineProps<{ editor: ReturnType<typeof useLayoutEditor>; error: string }>();

const bar = ref<HTMLElement>();
useSurfaceMorph(bar, () => props.editor.editing.value);
</script>
<template>
  <div ref="bar" class="edit-bar glass thick" :class="{ group: editor.editing.value }" role="toolbar" :aria-label="t('workflow.layout.toolbar')">
    <template v-if="editor.editing.value">
      <ToolButton icon="sparkles" :label="t('workflow.layout.arrange')" :loading="editor.busy.is('arrange')" @click="editor.arrange" />
      <BPressButton variant="on-glass" shape="round" :label="t('workflow.layout.undo')" :disabled="!editor.draft.canUndo.value" @click="editor.draft.undo"><BIcon name="redo" :size="16" class="flip" /></BPressButton>
      <BPressButton variant="on-glass" shape="round" :label="t('workflow.layout.redo')" :disabled="!editor.draft.canRedo.value" @click="editor.draft.redo"><BIcon name="redo" :size="16" /></BPressButton>
      <span class="spacer" />
      <ToolButton icon="close" :label="t('common.action.cancel')" @click="editor.cancel" />
      <BPressButton variant="primary" :data-tip="t('workflow.defaults.hint')" :disabled="!editor.dirty.value" :loading="editor.busy.is('save')" @click="editor.save"><BIcon name="check" :size="16" />{{ t('workflow.layout.save') }}</BPressButton>
    </template>
    <ToolButton v-else icon="edit" :label="t('workflow.layout.toolbar')" @click="editor.editing.value = true" />
  </div>
  <p v-if="editor.failed.value" class="b-err glass thick failed" role="alert">
    <BIcon name="alert" :size="16" />{{ t('workflow.edit.saveFailed', { error }) }}
    <BPressButton variant="secondary" @click="editor.reopen">{{ t('workflow.layout.reopen') }}</BPressButton>
  </p>
</template>
<style scoped>
/* 두 상태 모두 같은 여백: 단추와 첫 버튼 위치를 맞추고 받침만 펼친다. */
.edit-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px;border-radius:var(--r-pill)}
.edit-bar.group{border-radius:var(--r-tile)}
.failed{margin:0;padding:10px 14px;border-radius:var(--r-control)}
.spacer{flex:1}
.flip{transform:scaleX(-1)}
@media (max-width:767px){.edit-bar>.primary{flex:1 0 100%}}
</style>
