<script setup lang="ts">
// WF-004: 노드의 확장 단추. 이름은 엔진 화면의 지금 글이고, 누르는 동안 진행을 보인다.
import { BPressButton, t } from '@bitten/ui';
import type { NodeAction } from '../lib/nodeIndex';

defineProps<{
  actions: readonly NodeAction[];
  busy?: string | undefined;
  error?: { action: string; text: string } | undefined;
}>();
const emit = defineEmits<{ press: [action: string] }>();
</script>
<template>
  <div class="actions">
    <div v-for="a in actions" :key="a.action" class="action">
      <BPressButton variant="secondary" class="btn" :loading="busy === a.action" :disabled="!!busy && busy !== a.action" @click="emit('press', a.action)">{{ a.name }}</BPressButton>
      <p v-if="error?.action === a.action" class="b-err" role="alert">{{ t('workflow.action.failed', { reason: error.text }) }}</p>
    </div>
  </div>
</template>
<style scoped>
.actions{display:grid;gap:8px}
.action{display:grid;gap:4px}
.btn{width:100%}
.b-err{margin:0}
</style>
