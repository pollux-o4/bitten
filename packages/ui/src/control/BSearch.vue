<script setup lang="ts">
import './neu.css';
import BIcon from '../icons/BIcon.vue';

/** Control: 목록을 거르는 검색 칸. 실제 input[type=search]라 Esc로 지우기·모바일 검색 키보드가 그대로 동작한다. */
defineProps<{ label: string; placeholder?: string }>();
const text = defineModel<string>({ required: true });
</script>
<template>
  <label class="search neu-well">
    <BIcon name="search" :size="18" />
    <input v-model="text" type="search" :aria-label="label" :placeholder="placeholder" enterkeyhint="search" autocomplete="off" spellcheck="false" @keydown.esc="text = ''" />
  </label>
</template>
<style scoped>
.search{display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:0 14px;border-radius:var(--r-control);color:var(--ink-muted);cursor:text}
.search input{flex:1;min-width:0;border:0;background:none;outline:0;font:var(--fs-body)/1.4 var(--font-sans);color:var(--ink)}
.search input::placeholder{color:var(--ink-muted)}
.search:focus-within{outline:2px solid var(--tint);outline-offset:2px}
</style>
