<script setup lang="ts">
import type { ImageInput, WorkflowOptionDto } from '@bitten/contracts';
import { computed } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';
import { useTask } from '../lib/task';
import ImageSourcePicker from './ImageSourcePicker.vue';

/** EDIT-002 이미지 입력 칸(방장 전용): 업로드·내 그림·엔진 input에서 고른다. 참여자에게는 이미지 칸이 없다(domain memberEditable). 방장 포트가 OptionField에 꽂는다. */
const props = defineProps<{ option: WorkflowOptionDto; label: string }>();
const value = defineModel<unknown>({ required: true });
const { upload, state } = useBitten();
// 엔진 input 탭은 고른 엔진(자동이면 첫 엔진)의 파일을 보여 준다.
const engineId = computed(() => (state.primaryEngine !== 'auto' ? state.primaryEngine : state.health?.engines[0]?.id));
const { busy, run } = useTask();
const src = computed(() => {
  const v = value.value as Partial<{ asset: string; upload: string; engineInput: string }> | undefined;
  const id = typeof v === 'object' ? (v.asset ?? v.upload) : undefined;
  return id ? api.fileUrl(id, 'thumb') : undefined;
});
const hint = computed(() => {
  const v = value.value;
  if (typeof v === 'string') return v;
  return typeof v === 'object' && v && 'engineInput' in v ? String(v.engineInput) : undefined;
});
async function pick(file: File) {
  const up = await run(() => upload(file));
  if (up) value.value = { upload: up.id } satisfies ImageInput;
}
</script>
<template>
  <ImageSourcePicker :label="label" :src="src" :busy="busy" :engine-id="engineId" :hint="hint"
    :assets="state.assets" @pick-file="pick" @pick-input="(input) => (value = input)" @clear="value = props.option.value" />
</template>
