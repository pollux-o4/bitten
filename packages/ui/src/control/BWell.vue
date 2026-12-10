<script setup lang="ts">
import './neu.css';

/** Control: 움푹 들어간 입력 칸(프롬프트). 실제 textarea라 키보드·스크린리더가 그대로 동작한다. rows=1이면 한 줄 칸: Enter는 줄바꿈 대신 enter로 알린다(한글 조합 중 제외). */
const props = withDefaults(defineProps<{ placeholder?: string; label: string; rows?: number }>(), { rows: 2 });
const emit = defineEmits<{ enter: [] }>();
const text = defineModel<string>({ required: true });
function key(e: KeyboardEvent) {
  if (props.rows !== 1 || e.isComposing) return;
  e.preventDefault();
  emit('enter');
}
</script>
<template>
  <textarea v-model="text" class="well neu-well" :aria-label="label" :rows="rows" :placeholder="placeholder" :spellcheck="rows > 1" @keydown.enter="key" />
</template>
<style scoped>
.well{width:100%;box-sizing:border-box;resize:none;border-radius:var(--r-control);padding:14px;font:var(--fs-body)/1.4 var(--font-sans)}
.well::placeholder{color:var(--ink-muted)}
</style>
