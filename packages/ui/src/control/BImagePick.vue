<script setup lang="ts">
import { ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import './neu.css';

/**
 * Control: 편집 입력 이미지 칸. 비었으면 고르기(탭·끌어 놓기), 채워지면 미리보기 + 비우기. 실제 file input이라 키보드·스크린리더가 그대로 동작한다.
 * choose면 탭은 파일 창 대신 choose를 알린다(출처를 고르는 시트를 띄울 때). 파일 창은 browse()로 연다. 끌어 놓기는 그대로 pick.
 */
const props = defineProps<{
  label: string;
  src?: string | undefined;
  hint?: string | undefined;
  busy?: boolean;
  /** 칸 비율: portrait(3:4, 인물 사진 기본) · square(나란히 놓는 좁은 칸). */
  ratio?: 'portrait' | 'square';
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
.over .area{box-shadow:0 0 0 2px var(--accent)}
.pick[aria-busy=true] .area{opacity:.6}
.file{position:absolute;inset:0;opacity:0;cursor:pointer}
.file:focus-visible+*{outline:2px solid var(--accent);outline-offset:-4px}
.area img{width:100%;height:100%;object-fit:cover;transition:opacity var(--dur-fade) var(--ease-out)}
/* 고른 사진이 갑자기 튀어나오지 않게 비친 뒤 선명해진다(투명도만이라 동작 줄이기에서도 남는다). */
@starting-style{.area img{opacity:0}}
.empty{display:grid;justify-items:center;gap:4px;padding:12px;text-align:center;color:var(--ink-muted);font-size:var(--fs-footnote)}
.empty b{color:var(--ink);font-weight:600}
.empty small{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.tag{position:absolute;left:8px;bottom:8px;padding:2px 8px;border-radius:var(--r-pill);background:var(--glass-fill);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);font-size:var(--fs-caption);pointer-events:none}
.clear{position:absolute;top:0;right:0;width:var(--touch);height:var(--touch);display:grid;place-items:center;padding:0;border:0;background:none;cursor:pointer}
.dot{width:32px;height:32px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--glass-edge);background:var(--glass-fill);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);color:var(--ink);cursor:pointer}
</style>
