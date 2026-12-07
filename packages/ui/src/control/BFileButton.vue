<script setup lang="ts">
import { ref } from 'vue';
import BPressButton from './BPressButton.vue';

/** Control: 파일을 고르는 버튼(BPressButton 모양 + 숨은 file input, label은 input 이름). 맞는 확장자만 pick, 나머지는 reject. */
const props = withDefaults(
  defineProps<{
    accept: string;
    label: string;
    multiple?: boolean;
    busy?: boolean;
    variant?: 'primary' | 'secondary';
  }>(),
  { variant: 'primary' },
);
const emit = defineEmits<{ pick: [files: File[]]; reject: [names: string[]] }>();
const input = ref<HTMLInputElement>();
function change() {
  const files = [...(input.value?.files ?? [])];
  const exts = props.accept.split(',').map((e) => e.trim().toLowerCase());
  const fits = (f: File) => exts.some((e) => f.name.toLowerCase().endsWith(e));
  if (files.some(fits)) emit('pick', files.filter(fits));
  if (files.some((f) => !fits(f)))
    emit(
      'reject',
      files.filter((f) => !fits(f)).map((f) => f.name),
    );
  if (input.value) input.value.value = ''; // 같은 파일을 다시 골라도 change가 오게
}
</script>
<template>
  <BPressButton :variant="variant" :loading="busy" @click="input?.click()"><slot /></BPressButton>
  <input ref="input" type="file" :aria-label="label" :accept="accept" :multiple="multiple" hidden @change="change" />
</template>
