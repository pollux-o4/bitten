<script setup lang="ts">
import './neu.css';
import { computed, nextTick, ref, watch } from 'vue';
import BIcon from '../icons/BIcon.vue';

const props = defineProps<{ label: string; send: string; max: number; busy?: boolean; round?: boolean }>();
const emit = defineEmits<{ send: [text: string] }>();
const MAX_LINES = 5;
const draft = ref('');
const el = ref<HTMLTextAreaElement>();
const length = computed(() => [...draft.value.trim()].length);
const ready = computed(() => length.value > 0 && length.value <= props.max && !props.busy);
const near = computed(() => length.value > props.max * 0.9);
const fit = () => {
  const t = el.value;
  if (!t) return;
  t.style.height = 'auto';
  const cs = getComputedStyle(t);
  const line = Number.parseFloat(cs.lineHeight) || 20;
  const pad = Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom);
  t.style.height = `${Math.min(t.scrollHeight, line * MAX_LINES + pad)}px`;
};
watch(draft, () => nextTick(fit));
const fire = () => {
  if (!ready.value) return;
  emit('send', draft.value.trim());
  draft.value = '';
  el.value?.focus();
};
const touch = () => typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
function key(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229 || e.shiftKey || touch()) return;
  e.preventDefault();
  fire();
}
defineExpose({ focus: () => el.value?.focus() });
</script>
<template>
  <form class="compose" :class="{ round }" @submit.prevent="fire">
    <span class="field">
      <textarea ref="el" v-model="draft" class="well neu-well" rows="1" :aria-label="label" :placeholder="label" enterkeyhint="send" @keydown.enter="key" />
      <span v-if="near" class="count" :class="{ over: length > max }" aria-live="polite">{{ length }}/{{ max }}</span>
    </span>
    <button v-if="round" type="submit" class="go" :aria-label="send" :disabled="!ready"><BIcon name="arrowUp" :size="20" /></button>
    <button v-else type="submit" class="text" :disabled="!ready">{{ send }}</button>
  </form>
</template>
<style scoped>
.compose{display:flex;align-items:flex-end;gap:8px}
.field{position:relative;flex:1;min-width:0}
.well{display:block;width:100%;box-sizing:border-box;resize:none;overflow-y:auto;border:0;border-radius:calc(var(--touch) / 2);padding:11px 16px;min-height:var(--touch);font:var(--fs-body)/1.4 var(--font-sans);color:var(--ink)}
.well::placeholder{color:var(--ink-muted)}
.count{position:absolute;right:12px;top:-18px;color:var(--ink-muted);font-size:var(--fs-footnote);font-variant-numeric:tabular-nums}
.count.over{color:var(--danger)}
.text{flex:none;min-height:var(--touch);padding:0 8px;border:0;background:none;color:var(--tint-ink);font:inherit;font-weight:650;cursor:pointer}
.text:disabled{opacity:.4;cursor:default}
.go{flex:none;display:grid;place-items:center;width:var(--touch);height:var(--touch);border:0;border-radius:50%;background:var(--tint);color:var(--on-tint);cursor:pointer;transition:opacity var(--dur-fast) ease,scale var(--dur-fast) ease}
.go:disabled{opacity:.35;cursor:default}
.go:not(:disabled):active{scale:.92}
</style>
