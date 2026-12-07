<script setup lang="ts">
import type { ImageInput } from '@bitten/contracts';
import { BChip, BDial, BIcon, BImagePick, BPressButton, BWell } from '@bitten/ui';
import { computed, ref, watchEffect } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

/** EDIT-001: 작업 고르기 → 원본(필수)·참고(작업에 따라) → 지시 → 편집. 원본은 갤러리에서 넘겨받을 수 있다. */
const props = defineProps<{ sourceAsset?: string | undefined }>();
const { state, edit, upload } = useBitten();

interface Slot {
  input: ImageInput;
  src: string;
}
const task = ref('');
const prompt = ref('');
const count = ref(1);
const busy = ref(false);
const loading = ref<'source' | 'reference'>();
const source = ref<Slot | undefined>(
  props.sourceAsset ? { input: { asset: props.sourceAsset }, src: api.fileUrl(props.sourceAsset) } : undefined,
);
const reference = ref<Slot>();
watchEffect(() => {
  if (!task.value && state.tasks[0]) task.value = state.tasks[0].id;
});
const chosen = computed(() => state.tasks.find((t) => t.id === task.value));
const missing = computed(() => {
  const t = chosen.value;
  if (!t) return '쓸 수 있는 편집 작업이 없어요';
  if (!source.value) return '원본 이미지를 골라 주세요';
  if (t.needsReference && !reference.value) return '참고 이미지를 골라 주세요';
  if (t.needsPrompt && !prompt.value.trim()) return '무엇을 바꿀지 적어 주세요';
  return '';
});
const REF_HINT: Record<string, string> = {
  'head-swap': '가져올 얼굴·머리',
  'body-swap': '가져올 옷·체형',
  'pose-edit': '따라 할 포즈',
  'instruct-edit': '선택 · 함께 참고할 인물',
};

async function pick(slot: 'source' | 'reference', file: File) {
  loading.value = slot;
  const up = await upload(file);
  loading.value = undefined;
  if (!up) return;
  const value = { input: { upload: up.id }, src: api.fileUrl(up.id) };
  if (slot === 'source') source.value = value;
  else reference.value = value;
}

async function submit() {
  const t = chosen.value;
  if (missing.value || busy.value || !t || !source.value) return;
  busy.value = true;
  await edit({
    task: t.id,
    prompt: prompt.value.trim(),
    source: source.value.input,
    ...(reference.value ? { reference: reference.value.input } : {}),
    count: count.value,
  });
  busy.value = false;
}
</script>
<template>
  <form class="form" @submit.prevent="submit">
    <div class="chips" role="group" aria-label="편집 작업">
      <BChip v-for="t in state.tasks" :key="t.id" :pressed="task === t.id" @toggle="task = t.id">{{ t.label }}</BChip>
    </div>
    <div class="slots">
      <BImagePick label="원본" hint="바꿀 사진" :src="source?.src" :busy="loading === 'source'"
        @pick="pick('source', $event)" @clear="source = undefined" />
      <BImagePick v-if="chosen?.needsReference || chosen?.id === 'instruct-edit'" label="참고" :hint="REF_HINT[task]"
        :src="reference?.src" :busy="loading === 'reference'" @pick="pick('reference', $event)" @clear="reference = undefined" />
    </div>
    <BWell v-model="prompt" :label="chosen?.needsPrompt ? '지시' : '추가 지시(선택)'" :rows="2"
      :placeholder="chosen?.needsPrompt ? '예: 밤 장면으로 바꿔 줘' : '비워 두면 기본 틀로 편집해요'"
      @keydown.meta.enter="submit" @keydown.ctrl.enter="submit" />
    <div class="row">
      <BDial v-model="count" label="장" :options="[1, 2, 3, 4]" />
      <BPressButton variant="primary" type="submit" class="go" :disabled="!!missing" :loading="busy">편집</BPressButton>
    </div>
    <p class="meta">{{ missing || `${chosen?.label} · 원본 비율 1MP` }}</p>
    <p v-if="state.error" class="err" role="alert"><BIcon name="alert" :size="16" />{{ state.error }}</p>
  </form>
</template>
<style scoped>
.form{display:grid;gap:12px}
.slots{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;max-width:420px}
.row{display:flex;align-items:center;gap:10px}
.chips{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px;margin:-4px -2px}
.chips>*{flex:none;scroll-snap-align:start}
.go{margin-left:auto;height:56px;min-width:84px}
.meta{flex:1;min-width:0;margin:0;color:var(--ink-muted);font-size:var(--fs-caption)}
.err{display:flex;gap:6px;align-items:center;color:var(--danger);font-size:var(--fs-footnote);margin:0}
</style>
