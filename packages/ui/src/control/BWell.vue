<script setup lang="ts">
/** Control: 움푹 들어간 입력 칸(프롬프트). 실제 textarea라 스크린리더·키보드가 그대로 동작한다. */
defineProps<{ modelValue: string; placeholder?: string; label: string; rows?: number }>();
defineEmits<{ 'update:modelValue': [v: string] }>();
</script>
<template>
  <textarea class="well" :aria-label="label" :rows="rows ?? 2" :placeholder="placeholder" :value="modelValue"
    @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)" />
</template>
<style scoped>
.well{width:100%;box-sizing:border-box;resize:none;border:1px solid var(--neu-edge);border-radius:var(--r-control);padding:14px;font:var(--fs-body)/1.4 var(--font-sans);color:var(--ink);background:var(--neu-well);box-shadow:var(--neu-pressed)}
.well::placeholder{color:var(--ink-muted)}
</style>
