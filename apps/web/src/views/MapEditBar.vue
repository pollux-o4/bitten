<script setup lang="ts">
import { BIcon, BPressButton } from '@bitten/ui';
import type { useLayoutEditor } from '../lib/layoutEditor';

/** WF-003 배치 편집 도구 막대 + 저장 실패 안내. 상태와 동작은 useLayoutEditor 하나가 원본. */
defineProps<{ editor: ReturnType<typeof useLayoutEditor>; error: string }>();
</script>
<template>
  <div class="edit-bar" role="toolbar" aria-label="배치 편집">
    <template v-if="editor.editing.value">
      <BPressButton variant="secondary" :loading="editor.busy.is('arrange')" @click="editor.arrange"><BIcon name="sparkles" :size="16" />자동 정리</BPressButton>
      <BPressButton shape="round" label="되돌리기 (⌘Z)" :disabled="!editor.draft.canUndo.value" @click="editor.draft.undo"><BIcon name="redo" :size="16" class="flip" /></BPressButton>
      <BPressButton shape="round" label="다시 하기 (⇧⌘Z)" :disabled="!editor.draft.canRedo.value" @click="editor.draft.redo"><BIcon name="redo" :size="16" /></BPressButton>
      <span class="spacer" />
      <BPressButton variant="secondary" @click="editor.cancel">취소</BPressButton>
      <BPressButton variant="primary" :disabled="!editor.draft.dirty.value" :loading="editor.busy.is('save')" @click="editor.save"><BIcon name="check" :size="16" />ComfyUI 파일에 저장</BPressButton>
    </template>
    <BPressButton v-else variant="secondary" @click="editor.editing.value = true"><BIcon name="edit" :size="16" />배치 편집</BPressButton>
  </div>
  <p v-if="editor.failed.value" class="b-err" role="alert">
    <BIcon name="alert" :size="16" />저장하지 못했어요: {{ error }}. 그 사이 ComfyUI에서 저장했다면 다시 열어 주세요.
    <BPressButton variant="secondary" @click="editor.reopen">다시 열기</BPressButton>
  </p>
</template>
<style scoped>
.edit-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px}
.spacer{flex:1}
.flip{transform:scaleX(-1)}
/* 좁은 폭: 저장이 혼자 다음 줄에 떨어지지 않게 한 줄을 다 쓴다. */
@media (max-width:767px){.edit-bar>.primary{flex:1 0 100%}}
</style>
