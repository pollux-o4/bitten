<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import './neu.css';

const props = defineProps<{
  label: string;
  src?: string | undefined;
  hint?: string | undefined;
  busy?: boolean;
  /** 칸 비율: portrait(3:4, 인물 사진 기본) · square(나란히 놓는 좁은 칸). */
  /** compact: 폼 안 입력 칸. 폭과 상관없이 높이를 묶어(112~176px) 한 장이 화면을 덮지 않게, 그림은 자르지 않고 담는다. */
  ratio?: 'portrait' | 'square' | 'compact';
  choose?: boolean;
}>();
const emit = defineEmits<{ pick: [file: File]; clear: []; choose: [el: HTMLElement] }>();
const input = ref<HTMLInputElement>();
const over = ref(false);
const ACCEPT = 'image/png,image/jpeg,image/webp';
function take(file: File | undefined) {
  if (file && ACCEPT.split(',').includes(file.type)) emit('pick', file);
}
function change() {
  take(input.value?.files?.[0]);
  if (input.value) input.value.value = ''; // 같은 파일을 다시 골라도 change가 오게
}
/** 파일 창 열기(출처 시트의 '이 기기에서'). 사용자 탭 안에서 불러야 열린다. */
let browsing = false;
function browse() {
  browsing = true;
  input.value?.click();
}
defineExpose({ browse });
function tap(e: MouseEvent) {
  if (!props.choose || browsing) {
    browsing = false;
    return;
  }
  e.preventDefault();
  emit('choose', e.currentTarget as HTMLElement);
}
function drop(e: DragEvent) {
  over.value = false;
  take(e.dataTransfer?.files[0]);
}
</script>
<template>
  <div class="pick" :class="[{ over }, ratio ?? 'portrait']" :aria-busy="props.busy || undefined">
    <label class="area neu-well" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="drop">
      <input ref="input" type="file" :accept="ACCEPT" class="file" :aria-label="t('image.pick.choose', { label })" :aria-haspopup="choose ? 'dialog' : undefined" @click="tap" @change="change" />
      <img v-if="src" :src="src" :alt="label" />
      <span v-else class="empty"><BIcon name="plus" :size="22" /><b>{{ label }}</b><small v-if="hint">{{ hint }}</small></span>
    </label>
    <template v-if="src">
      <span class="tag">{{ label }}</span>
      <button type="button" class="clear" :aria-label="t('image.pick.clear', { label })" @click="emit('clear')"><span class="dot"><BIcon name="close" :size="16" /></span></button>
    </template>
  </div>
</template>
<style scoped>
.pick{position:relative;min-width:0}
.area{position:relative;display:grid;place-items:center;aspect-ratio:3/4;border-radius:var(--r-control);overflow:hidden;cursor:pointer;transition:box-shadow var(--dur-fast)}
.square .area{aspect-ratio:1}
.compact .area{aspect-ratio:auto;height:clamp(112px,32vw,176px)}
.compact .area img{object-fit:contain}
.over .area{box-shadow:0 0 0 2px var(--accent)}
.pick[aria-busy=true] .area{opacity:.6}
.file{position:absolute;inset:0;opacity:0;cursor:pointer}
.file:focus-visible+*{outline:2px solid var(--accent);outline-offset:-4px}
.area img{width:100%;height:100%;object-fit:cover;transition:opacity var(--dur-fade) var(--ease-out)}
/* 고른 사진이 갑자기 튀어나오지 않게 비친 뒤 선명해진다. */
@starting-style{.area img{opacity:0}}
.empty{display:grid;justify-items:center;gap:4px;padding:12px;text-align:center;color:var(--ink-muted);font-size:var(--fs-footnote)}
.empty b{color:var(--ink);font-weight:600}
.empty small{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tag{position:absolute;left:8px;bottom:8px;padding:2px 8px;border-radius:var(--r-pill);background:var(--glass-fill);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);font-size:var(--fs-caption);pointer-events:none}
.clear{position:absolute;top:0;right:0;width:var(--touch);height:var(--touch);display:grid;place-items:center;padding:0;border:0;background:none;cursor:pointer}
.dot{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--glass-edge);background:var(--glass-fill);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);color:var(--ink);cursor:pointer}
</style>
