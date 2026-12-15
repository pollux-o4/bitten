<script setup lang="ts">
import { ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import BWell from '../control/BWell.vue';

/** 글 한 줄 보내기(댓글·메시지 공통): 입력칸 + 보내기. 빈 글·길이 초과는 보내지 않고, 보내면 비운다. */
const props = defineProps<{ label: string; send: string; max: number; busy?: boolean }>();
const emit = defineEmits<{ send: [text: string] }>();
const draft = ref('');
const over = () => [...draft.value.trim()].length > props.max;
const fire = () => {
  const text = draft.value.trim();
  if (!text || over() || props.busy) return;
  emit('send', text);
  draft.value = '';
};
const root = ref<HTMLElement>();
defineExpose({ focus: () => root.value?.querySelector<HTMLElement>('textarea,input')?.focus() });
</script>
<template>
  <div ref="root" class="compose">
    <BWell v-model="draft" class="field" :label="label" :placeholder="label" :rows="1" @enter="fire" />
    <BPressButton variant="plain" class="send" :disabled="!draft.trim() || over() || busy" @click="fire">{{ send }}</BPressButton>
  </div>
</template>
<style scoped>
.compose{display:flex;align-items:flex-end;gap:6px}
.field{flex:1;min-width:0}
.send{color:var(--tint-ink);font-weight:650;border:0}
</style>
