<script setup lang="ts">
import type { ImageInput, WorkflowOptionDto } from '@bitten/contracts';
import { BCombo, BImagePick, BToggle, BWell } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { optionLabel, parseOption } from '../lib/options';
import { useBitten } from '../lib/store';

/** WF-002·CUS-001: 옵션 하나의 입력 칸. 종류별 Control 부품(엔진이 선택지를 주면 고르기), 값은 그래프 값(이미지는 ImageInput). */
/** label: 칸 위에 보일 이름(없으면 '입력 · 노드 종류'). */
const props = defineProps<{ option: WorkflowOptionDto; label?: string }>();
const value = defineModel<unknown>({ required: true });
const { upload } = useBitten();
const label = computed(() => props.label ?? optionLabel(props.option));
const busy = ref(false);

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
  const v = value.value as Partial<{ asset: string; upload: string }> | undefined;
  const id = typeof v === 'object' ? (v.asset ?? v.upload) : undefined;
  return id ? api.fileUrl(id) : undefined;
});
async function pick(file: File) {
  busy.value = true;
  const up = await upload(file);
  busy.value = false;
  if (up) value.value = { upload: up.id } satisfies ImageInput;
}
</script>
<template>
  <div class="field">
    <BImagePick v-if="option.kind === 'image'" :label="label" :src="src" :busy="busy"
      :hint="typeof value === 'string' ? value : undefined" @pick="pick" @clear="value = option.value" />
    <template v-else-if="option.choices?.length">
      <span class="name">{{ label }}</span>
      <BCombo v-model="selected" :label="label" :options="option.choices" />
    </template>
    <template v-else-if="option.kind === 'boolean'">
      <span class="name">{{ label }}</span><BToggle v-model="on" :label="label" />
    </template>
    <template v-else>
      <span class="name">{{ label }}</span>
      <BWell v-model="text" :label="label" :rows="option.kind === 'text' ? 2 : 1" />
    </template>
  </div>
</template>
<style scoped>
.field{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0}
.name{font-size:var(--fs-caption);color:var(--ink-muted)}
</style>
