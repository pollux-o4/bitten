<script setup lang="ts">
import { BChip, BPressButton, BWell, t } from '@bitten/ui';
import { ref } from 'vue';
import { useBitten } from '../lib/store';

/** CUS-001 추가: 워크플로 고르기 → 이름. 만든 뒤 설정(노출 토글)으로 넘어간다. */
const emit = defineEmits<{ created: [id: string]; cancel: [] }>();
const { state, createCustom } = useBitten();
const workflow = ref('');
const name = ref('');

function choose(id: string, label: string) {
  workflow.value = id;
  if (!name.value) name.value = label;
}
async function add() {
  if (!workflow.value || !name.value.trim()) return;
  const c = await createCustom({ workflow: workflow.value, name: name.value.trim() });
  if (c) emit('created', c.id);
}
</script>
<template>
  <form class="b-form" @submit.prevent="add">
    <p class="b-meta">어떤 워크플로를 가져올까요?</p>
    <div class="b-chips b-scroll-x" role="group" aria-label="워크플로">
      <BChip v-for="w in state.workflows" :key="w.id" :pressed="workflow === w.id" @toggle="choose(w.id, w.name)">{{ w.name }}</BChip>
    </div>
    <p v-if="!state.workflows.length" class="b-meta">{{ t('custom.add.empty') }}</p>
    <BWell v-model="name" label="커스텀 이름" :rows="1" placeholder="이름" />
    <div class="b-row">
      <BPressButton variant="secondary" type="button" @click="emit('cancel')">취소</BPressButton>
      <BPressButton variant="primary" type="submit" class="b-go" :disabled="!workflow || !name.trim()">다음</BPressButton>
    </div>
  </form>
</template>
