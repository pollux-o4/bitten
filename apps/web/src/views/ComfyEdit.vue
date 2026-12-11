<script setup lang="ts">
import { BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { editorHref } from '../lib/comfyEditor';
import { activeBaseUrl } from '../lib/hosts';

/** WF-002: bitten에서 고칠 수 없는 칸을 ComfyUI에서 고치러 간다. 저장하고 돌아오면 이 화면이 새 값을 받는다. */
const props = defineProps<{
  editor: string;
  path: string;
  /** 이 노드의 ComfyUI 전용 칸 이름(없으면 워크플로 전체). */
  inputs?: readonly string[] | undefined;
}>();
const href = computed(() => editorHref(props.editor, activeBaseUrl() || window.location.href));
</script>
<template>
  <div class="comfy">
    <p class="b-meta">
      <template v-if="inputs?.length">{{ t('workflow.comfy.special', { inputs: inputs.join(', ') }) }}<br></template>
      {{ t('workflow.comfy.hint', { path }) }}
    </p>
    <BPressButton variant="secondary" :href="href" target="_blank" rel="noopener">{{ t('workflow.comfy.edit') }}</BPressButton>
  </div>
</template>
<style scoped>
.comfy{display:grid;gap:10px;padding:8px 0}
.comfy p{margin:0;overflow-wrap:anywhere}
</style>
