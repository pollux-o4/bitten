<script setup lang="ts">
import { BIcon, BPressButton, t } from '@bitten/ui';
import { ref } from 'vue';
import type { useLayoutEditor } from '../lib/layoutEditor';
import { useSurfaceMorph } from '../lib/surfaceMorph';
import ToolButton from './ToolButton.vue';

/** WF-003 배치 편집 도구 막대 + 저장 실패 안내. 상태와 동작은 useLayoutEditor 하나가 원본. */
const props = defineProps<{ editor: ReturnType<typeof useLayoutEditor>; error: string }>();

/** 편집 단추 ↔ 막대: 같은 받침이 단추 자리에서 막대로 펼쳐지고, 닫을 땐 단추로 접혀 돌아온다. */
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
/* 캔버스 위에 뜨는 막대: 두꺼운 재질 + 평면 버튼(돌출 그림자의 밝은 쪽이 어두운 캔버스에서 번져 보이지 않게). */
/* 받침은 두 상태 모두 같은 안쪽 여백: 편집 단추와 막대의 첫 단추가 같은 자리·같은 크기에 있고 받침만 옆으로 펼쳐진다.
   단추 하나(편집 시작)면 알약 모서리, 막대(편집 중)면 타일 모서리. */
.edit-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px;border-radius:var(--r-pill)}
.edit-bar.group{border-radius:var(--r-tile)}
.failed{margin:0;padding:10px 14px;border-radius:var(--r-control)}
.spacer{flex:1}
.flip{transform:scaleX(-1)}
/* 좁은 폭: 저장이 혼자 다음 줄에 떨어지지 않게 한 줄을 다 쓴다. */
@media (max-width:767px){.edit-bar>.primary{flex:1 0 100%}}
</style>
