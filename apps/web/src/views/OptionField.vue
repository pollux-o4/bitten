<script setup lang="ts">
import type { ImageInput, WorkflowOptionDto } from '@bitten/contracts';
import { BCombo, BToggle, BWell } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { optionLabel, parseOption } from '../lib/options';
import { useBitten } from '../lib/store';
import { useTask } from '../lib/task';
import ImageSourcePicker from './ImageSourcePicker.vue';

/** WF-002·CUS-001: 옵션 하나의 입력 칸. 종류별 Control 부품(엔진이 선택지를 주면 고르기), 값은 그래프 값(이미지는 ImageInput). */
/** label: 칸 위에 보일 이름(없으면 '입력 · 노드 종류'). */
/** shut: 접힌 글 칸의 줄 수(홈은 짧게). */
const props = defineProps<{ option: WorkflowOptionDto; label?: string | undefined; shut?: number }>();
const value = defineModel<unknown>({ required: true });
const { upload, state } = useBitten();
// EDIT-002: 엔진 input 탭은 고른 엔진(자동이면 첫 엔진)의 파일을 보여 준다.
const engineId = computed(() => (state.primaryEngine !== 'auto' ? state.primaryEngine : state.health?.engines[0]?.id));
const label = computed(() => props.label ?? optionLabel(props.option));
const { busy, run } = useTask();

const text = computed({
  get: () => (value.value === undefined ? '' : String(value.value)),
  set: (raw: string) => {
    const next = parseOption(props.option.kind, raw);
    if (next !== undefined) value.value = next;
  },
});
const selected = computed({ get: () => String(value.value ?? ''), set: (v: string) => (value.value = v) });
const on = computed({ get: () => value.value === true, set: (b: boolean) => (value.value = b) });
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
  <div class="field">
    <ImageSourcePicker v-if="option.kind === 'image'" :label="label" :src="src" :busy="busy" :engine-id="engineId" :hint="hint"
      :assets="state.assets" @pick-file="pick" @pick-input="(input) => (value = input)" @clear="value = option.value" />
    <template v-else-if="option.choices?.length">
      <span class="name">{{ label }}</span>
      <BCombo v-model="selected" :label="label" :options="option.choices" />
    </template>
    <template v-else-if="option.kind === 'boolean'">
      <span class="name">{{ label }}</span><BToggle v-model="on" :label="label" />
    </template>
    <template v-else>
      <span class="name">{{ label }}</span>
      <BWell v-model="text" :label="label" :rows="option.kind === 'text' ? 2 : 1" v-bind="shut ? { shut } : {}" />
    </template>
  </div>
</template>
<style scoped>
.field{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0}
.name{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>
