<script setup lang="ts">
import { BError, BWell } from '@bitten/ui';

/** 입력 칸 한 개(계정·초대 공통): 이름표 · 칸 · 도움말, 거절 이유가 있으면 도움말 자리에 오류 한 줄. */
defineProps<{ label: string; note?: string | undefined; error?: string | undefined; secret?: boolean }>();
const emit = defineEmits<{ enter: [] }>();
const text = defineModel<string>({ required: true });
</script>
<template>
  <label class="field">
    <span class="b-meta">{{ label }}</span>
    <BWell v-model="text" :label="label" :rows="1" :secret="secret" @enter="emit('enter')" />
    <BError v-if="error" :text="error" />
    <span v-else-if="note" class="b-meta">{{ note }}</span>
  </label>
</template>
<style scoped>
.field{display:grid;gap:calc(var(--gap-tile) / 2)}
</style>
