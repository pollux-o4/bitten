<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BCombo, BToggle, BWell } from '@bitten/ui';
import { computed, ref } from 'vue';
import { useGen } from '../lib/gen-port';
import { optionLabel, parseOption } from '../lib/options';

/** WF-002·CUS-001: 옵션 하나의 입력 칸. 종류별 Control 부품(엔진이 선택지를 주면 고르기), 값은 그래프 값(이미지는 ImageInput). */
/** label: 칸 위에 보일 이름(없으면 '입력 · 노드 종류'). */
/** shut: 접힌 글 칸의 줄 수(홈은 짧게). */
const props = defineProps<{ option: WorkflowOptionDto; label?: string | undefined; shut?: number }>();
const value = defineModel<unknown>({ required: true });
/** 이미지 칸은 역할 포트가 준다(방장만). 없는 역할은 이미지 칸을 받지 않는다. */
const imageField = useGen().imageField;
const label = computed(() => props.label ?? optionLabel(props.option));

const text = computed({
  get: () => (value.value === undefined ? '' : String(value.value)),
  set: (raw: string) => {
    const next = parseOption(props.option.kind, raw);
    if (next !== undefined) value.value = next;
  },
});
const selected = computed({ get: () => String(value.value ?? ''), set: (v: string) => (value.value = v) });
const on = computed({ get: () => value.value === true, set: (b: boolean) => (value.value = b) });
</script>
<template>
  <div class="field" :class="{ inline: option.kind === 'boolean' && !option.choices?.length }">
    <component :is="imageField" v-if="option.kind === 'image' && imageField" v-model="value" :option="option" :label="label" />
    <template v-else-if="option.choices?.length">
      <span class="b-label">{{ label }}</span>
      <BCombo v-model="selected" :label="label" :options="option.choices" />
    </template>
    <template v-else-if="option.kind === 'boolean'">
      <span class="b-label">{{ label }}</span><BToggle v-model="on" :label="label" />
    </template>
    <template v-else>
      <span class="b-label">{{ label }}</span>
      <BWell v-model="text" :label="label" :rows="option.kind === 'text' ? 2 : 1" v-bind="shut ? { shut } : {}" />
    </template>
  </div>
</template>
<style scoped>
.field{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0}
/* 켜고 끄기는 설정 앱처럼 이름 왼쪽 · 스위치 오른쪽 한 줄(스위치만 덩그러니 가운데 서지 않게). */
.inline{grid-template-columns:minmax(0,1fr) auto;align-items:center;min-height:var(--touch)}
</style>
