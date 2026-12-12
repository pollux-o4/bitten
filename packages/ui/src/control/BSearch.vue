<script setup lang="ts">
import './neu.css';
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';

/** Control: 목록을 거르는 검색 칸. 실제 input[type=search]라 Esc로 지우기·모바일 검색 키보드가 그대로 동작한다. */
defineProps<{ label: string; placeholder?: string }>();
const text = defineModel<string>({ required: true });
const input = ref<HTMLInputElement>();
function clear() {
  text.value = '';
  input.value?.focus();
}
/** 적은 글이 있으면 지우기만 하고, 담고 있는 시트는 닫지 않는다. */
function esc(e: KeyboardEvent) {
  if (!text.value) return;
  e.stopPropagation();
  text.value = '';
}
</script>
<template>
  <label class="search neu-well">
    <BIcon name="search" :size="18" />
    <input ref="input" v-model="text" type="search" :aria-label="label" :placeholder="placeholder" enterkeyhint="search" autocomplete="off" spellcheck="false" @keydown.esc="esc" />
    <button v-if="text" type="button" class="clear" :aria-label="t('common.action.clearSearch')" @click.prevent="clear"><BIcon name="close" :size="16" /></button>
  </label>
</template>
<style scoped>
.search{--sink:var(--inset-sm);display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:0 14px;border-radius:var(--r-control);color:var(--ink-muted);cursor:text}
.search input{flex:1;width:0;min-width:0;border:0;background:none;outline:0;font:var(--fs-body)/1.4 var(--font-sans);color:var(--ink)}
.search input::placeholder{color:var(--ink-muted)}
.search input::-webkit-search-cancel-button{display:none}
.clear{flex:none;display:grid;place-items:center;width:var(--touch);height:var(--touch);margin-right:-12px;padding:0;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer;transition:color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out)}
.clear:active{transform:scale(.92)}
@media (hover:hover){.clear:hover{color:var(--ink)}}
/* iOS는 16px보다 작은 입력칸을 누르면 화면을 확대한다: 손가락 기기에서는 제목 크기(17px)로. */
@media (pointer:coarse){.search input{font-size:var(--fs-title)}}
.search:focus-within{outline:2px solid var(--tint);outline-offset:2px}
</style>
