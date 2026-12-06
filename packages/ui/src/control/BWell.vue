<script setup lang="ts">
import './neu.css';

/** Control: 움푹 들어간 입력 칸(프롬프트). 실제 textarea라 키보드·스크린리더가 그대로 동작한다. */
withDefaults(defineProps<{ placeholder?: string; label: string; rows?: number }>(), { rows: 2 });
const text = defineModel<string>({ required: true });
</script>
<template>
  <textarea v-model="text" class="well neu-well" :aria-label="label" :rows="rows" :placeholder="placeholder" />
</template>
<style scoped>
.well{width:100%;box-sizing:border-box;resize:none;border-radius:var(--r-control);padding:14px;font:var(--fs-body)/1.4 var(--font-sans)}
.well::placeholder{color:var(--ink-muted)}
</style>
