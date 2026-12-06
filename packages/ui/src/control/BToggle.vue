<script setup lang="ts">
/** Control: on/off 스위치. 켜짐은 success 채움으로 그림자 외 단서를 준다. */
const props = defineProps<{ modelValue: boolean; label: string; disabled?: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [v: boolean] }>();
</script>
<template>
  <button class="tog" role="switch" :aria-checked="modelValue" :aria-label="label" :disabled="disabled"
    @click="emit('update:modelValue', !props.modelValue)" />
</template>
<style scoped>
.tog{width:52px;height:30px;border-radius:15px;position:relative;border:1px solid var(--neu-edge);background:var(--neu-well);box-shadow:var(--neu-pressed);cursor:pointer;flex:none}
.tog::after{content:"";position:absolute;top:2px;left:2px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:1px 2px 4px rgba(0,0,0,.25);transition:left var(--dur-base) var(--spring)}
.tog[aria-checked=true]{background:var(--success)}
.tog[aria-checked=true]::after{left:24px}
.tog:disabled{opacity:.4}
</style>
