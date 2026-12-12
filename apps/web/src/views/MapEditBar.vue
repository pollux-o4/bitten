<script setup lang="ts">
import { BIcon, BPressButton, t } from '@bitten/ui';
import type { useLayoutEditor } from '../lib/layoutEditor';

/** WF-003 배치 편집 도구 막대 + 저장 실패 안내. 상태와 동작은 useLayoutEditor 하나가 원본. */
defineProps<{ editor: ReturnType<typeof useLayoutEditor>; error: string }>();
</script>
<template>
  <div class="edit-bar glass thick" role="toolbar" :aria-label="t('workflow.layout.toolbar')">
    <template v-if="editor.editing.value">
      <BPressButton variant="on-glass" :loading="editor.busy.is('arrange')" @click="editor.arrange"><BIcon name="sparkles" :size="16" />{{ t('workflow.layout.arrange') }}</BPressButton>
      <BPressButton variant="on-glass" shape="round" :label="t('workflow.layout.undo')" :disabled="!editor.draft.canUndo.value" @click="editor.draft.undo"><BIcon name="redo" :size="16" class="flip" /></BPressButton>
      <BPressButton variant="on-glass" shape="round" :label="t('workflow.layout.redo')" :disabled="!editor.draft.canRedo.value" @click="editor.draft.redo"><BIcon name="redo" :size="16" /></BPressButton>
      <span class="spacer" />
      <BPressButton variant="on-glass" @click="editor.cancel">{{ t('common.action.cancel') }}</BPressButton>
      <BPressButton variant="primary" :disabled="!editor.draft.dirty.value" :loading="editor.busy.is('save')" @click="editor.save"><BIcon name="check" :size="16" />{{ t('workflow.layout.save') }}</BPressButton>
    </template>
    <BPressButton v-else variant="on-glass" @click="editor.editing.value = true"><BIcon name="edit" :size="16" />{{ t('workflow.layout.toolbar') }}</BPressButton>
  </div>
  <p v-if="editor.failed.value" class="b-err glass thick failed" role="alert">
    <BIcon name="alert" :size="16" />{{ t('workflow.edit.saveFailed', { error }) }}
    <BPressButton variant="secondary" @click="editor.reopen">{{ t('workflow.layout.reopen') }}</BPressButton>
  </p>
</template>
<style scoped>
/* 캔버스 위에 뜨는 막대: 두꺼운 재질 + 평면 버튼(돌출 그림자의 밝은 쪽이 어두운 캔버스에서 번져 보이지 않게). */
.edit-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px;border-radius:var(--r-tile)}
.failed{margin:0;padding:10px 14px;border-radius:var(--r-control)}
.spacer{flex:1}
.flip{transform:scaleX(-1)}
/* 좁은 폭: 저장이 혼자 다음 줄에 떨어지지 않게 한 줄을 다 쓴다. */
@media (max-width:767px){.edit-bar>.primary{flex:1 0 100%}}
</style>
