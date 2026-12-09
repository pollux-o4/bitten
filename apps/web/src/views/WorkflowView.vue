<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useBitten } from '../lib/store';
import OfficialWorkflows from './OfficialWorkflows.vue';
import WorkflowDetail from './WorkflowDetail.vue';
import WorkflowList from './WorkflowList.vue';

/**
 * WF-002: 워크플로 탭. 원본은 엔진의 workflows/ 폴더(ComfyUI 사이드바와 같은 자리).
 * 이 화면은 목록 ↔ 상세 전환과 동기화만 맡는다(각 화면은 WorkflowList · WorkflowDetail).
 */
const emit = defineEmits<{ promoted: [customId: string] }>();
const { details, detail, loadLibrary } = useBitten();

const openId = ref('');
const notice = ref('');
const open = computed(() => details.get(openId.value));

async function show(id: string) {
  if (!(await detail(id))) return;
  openId.value = id;
  notice.value = '';
  window.scrollTo({ top: 0 });
}
function removed(name: string) {
  openId.value = '';
  notice.value = `'${name}'을 지웠어요.`;
}
/** 목록일 때만, 창에 돌아오면 ComfyUI에서 저장한 것을 다시 읽는다. */
function sync() {
  if (!openId.value && document.visibilityState === 'visible') void loadLibrary();
}
onMounted(() => {
  window.addEventListener('focus', sync);
  document.addEventListener('visibilitychange', sync);
});
onUnmounted(() => {
  window.removeEventListener('focus', sync);
  document.removeEventListener('visibilitychange', sync);
});
</script>
<template>
  <WorkflowDetail v-if="open" :workflow="open" @back="openId = ''" @opened="show" @removed="removed" @promoted="emit('promoted', $event)" />
  <template v-else>
    <OfficialWorkflows />
    <WorkflowList :notice="notice" @open="show" />
  </template>
</template>
