<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import './neu.css';

/**
 * Control: 파일 올리기 칸(탭해서 고르기 · 끌어 놓기). accept는 확장자 목록(`.json,.png`).
 * 맞는 파일만 pick으로 내보내고, 나머지는 reject로 알린다. 실제 file input이라 키보드·스크린리더가 그대로 동작한다.
 */
const props = defineProps<{ label: string; accept: string; hint?: string | undefined; busy?: boolean }>();
const emit = defineEmits<{ pick: [files: File[]]; reject: [names: string[]] }>();
const input = ref<HTMLInputElement>();
const over = ref(false);

function take(list: FileList | null | undefined) {
  const files = [...(list ?? [])];
  const exts = props.accept.split(',').map((e) => e.trim().toLowerCase());
  const fits = (f: File) => exts.some((e) => f.name.toLowerCase().endsWith(e));
  const ok = files.filter(fits);
  const bad = files.filter((f) => !fits(f)).map((f) => f.name);
  if (ok.length) emit('pick', ok);
  if (bad.length) emit('reject', bad);
}
function change() {
  take(input.value?.files);
  if (input.value) input.value.value = ''; // 같은 파일을 다시 골라도 change가 오게
}
function drop(e: DragEvent) {
  over.value = false;
  take(e.dataTransfer?.files);
}
</script>
<template>
  <label
    class="drop neu-well"
    :class="{ over }"
    :aria-busy="props.busy || undefined"
    @dragover.prevent="over = true"
    @dragleave="over = false"
    @drop.prevent="drop"
  >
    <input ref="input" type="file" multiple :accept="accept" class="file" :aria-label="t('image.pick.choose', { label })" @change="change" />
    <BIcon name="plus" :size="22" />
    <b>{{ label }}</b>
    <small v-if="hint">{{ hint }}</small>
  </label>
</template>
<style scoped>
.drop{position:relative;display:grid;justify-items:center;align-content:center;gap:4px;min-height:120px;padding:16px;border-radius:var(--r-control);text-align:center;color:var(--ink-muted);font-size:var(--fs-footnote);cursor:pointer;transition:box-shadow var(--dur-fast)}
.drop b{color:var(--ink);font-weight:600}
.over{box-shadow:0 0 0 2px var(--accent)}
.drop[aria-busy=true]{opacity:.6}
.file{position:absolute;inset:0;opacity:0;cursor:pointer}
.file:focus-visible~b{outline:2px solid var(--accent);outline-offset:4px}
</style>
