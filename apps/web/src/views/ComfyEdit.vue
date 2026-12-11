<script setup lang="ts">
import { BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { copyText } from '../lib/clipboard';
import { editorHref } from '../lib/comfyEditor';
import { activeBaseUrl } from '../lib/hosts';
import { notify } from '../lib/toast';

/** WF-002: bitten에서 고칠 수 없는 칸을 ComfyUI에서 고치러 간다. 저장하고 돌아오면 이 화면이 새 값을 받는다. */
const props = defineProps<{
  editor: string;
  path: string;
  /** 고른 노드에 여기서 못 고치는 값이 있다(아니면 워크플로 전체). */
  special?: boolean;
}>();
const href = computed(() => editorHref(props.editor, activeBaseUrl() || window.location.href));
/** ComfyUI 워크플로 목록에서 찾을 이름(폴더·확장자 없이). */
const name = computed(
  () =>
    props.path
      .split('/')
      .at(-1)
      ?.replace(/\.json$/i, '') ?? '',
);
async function copy() {
  notify({ message: t((await copyText(name.value)) ? 'workflow.comfy.copied' : 'workflow.comfy.copyFailed') });
}
</script>
<template>
  <div class="comfy">
    <p class="b-meta">{{ t(special ? 'workflow.comfy.special' : 'workflow.comfy.hint') }}</p>
    <div class="acts">
      <BPressButton variant="secondary" :data-tip="name" @click="copy">{{ t('workflow.comfy.copy') }}</BPressButton>
      <BPressButton variant="secondary" :href="href" target="_blank" rel="noopener">{{ t('workflow.comfy.edit') }}</BPressButton>
    </div>
  </div>
</template>
<style scoped>
.comfy{display:grid;gap:10px;padding:8px 0}
.comfy p{margin:0}
.acts{display:flex;flex-wrap:wrap;gap:10px}
.acts>*{flex:1 1 auto}
</style>
