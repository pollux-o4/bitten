<script setup lang="ts">
import './neu.css';

/** Control: on/off 스위치. 켜짐은 success 채움으로 그림자 외 단서를 준다. */
defineProps<{ label: string; disabled?: boolean }>();
const on = defineModel<boolean>({ required: true });
</script>
<template>
  <button type="button" class="tog neu-well" role="switch" :aria-checked="on" :aria-label="label" :disabled="disabled" @click="on = !on" />
</template>
<style scoped>
.tog{width:52px;height:30px;border-radius:15px;position:relative;cursor:pointer;flex:none}
.tog::after{content:"";position:absolute;top:2px;left:2px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:1px 2px 4px rgba(0,0,0,.25);transition:left var(--dur-base) var(--spring)}
.tog[aria-checked=true]{background:var(--success)}
.tog[aria-checked=true]::after{left:24px}
.tog:disabled{opacity:.4}
</style>
