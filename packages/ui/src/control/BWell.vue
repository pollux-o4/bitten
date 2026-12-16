<script setup lang="ts">
import './neu.css';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useObserved } from '../measure/size';
import BFoldToggle from './BFoldToggle.vue';
import { contentHeight, foldHeight } from './fold';

/** field-sizing Firefox 미지원으로 숨은 거울 칸으로 높이 측정. */
const props = withDefaults(
  defineProps<{ placeholder?: string; label: string; rows?: number; secret?: boolean; shut?: number }>(),
  {
    rows: 2,
    shut: 8,
  },
);
const emit = defineEmits<{ enter: [] }>();
const text = defineModel<string>({ required: true });
const el = ref<HTMLTextAreaElement | null>(null);
const field = ref<HTMLElement | null>(null);
const open = ref(false);
const reveal = ref(false);
const multi = computed(() => props.rows > 1);
const over = ref(false);
function fit() {
  const now = el.value;
  if (!now || !multi.value) return;
  const cs = getComputedStyle(now);
  const pad = Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom);
  const line = Number.parseFloat(cs.lineHeight);
  const r = foldHeight({
    full: contentHeight(now),
    line,
    pad,
    rows: props.rows,
    shut: props.shut,
    viewport: window.innerHeight,
    open: open.value,
  });
  over.value = r.over;
  now.style.height = `${r.height}px`;
}
onMounted(fit);
// 접힌 시트 안 초기 폭 0 오측정 방지용 폭 변화 재측정(높이 변화는 무시)
let width = 0;
useObserved(field, (box) => {
  const w = box.clientWidth;
  if (w !== width) {
    width = w;
    fit();
  }
});
watch([text, open], () => nextTick(fit));
// 접을 때 미리보기는 글 처음부터: 높이가 줄어드는 동안 함께 부드럽게 맨 위로(접힌 칸은 스크롤바가 없어 직접 되돌릴 수 없다).
watch(open, (v) => {
  if (!v) el.value?.scrollTo({ top: 0, behavior: 'smooth' });
});
// 키보드로 들어오면 브라우저가 커서를 글 끝에 두며 안쪽을 순간 이동시킨다: 처음에 커서를 둬 미리보기 자리를 지킨다. 마우스·터치는 누른 자리 그대로.
let pointer = false;
const press = (v: boolean) => {
  pointer = v;
};
function enter() {
  if (!toggle.value || open.value) return;
  if (!pointer && el.value) {
    el.value.setSelectionRange(0, 0);
    el.value.scrollTop = 0;
  }
  open.value = true;
}
const toggle = computed(() => multi.value && (over.value || open.value));
function key(e: KeyboardEvent) {
  if (props.rows !== 1 || e.isComposing) return;
  e.preventDefault();
  emit('enter');
}
</script>
<template>
  <div class="box" :class="{ multi, open, toggle }">
    <div v-if="secret" class="field">
      <input v-model="text" class="well neu-well secret" :type="reveal ? 'text' : 'password'" :aria-label="label" :placeholder="placeholder" autocomplete="new-password" autocapitalize="off" spellcheck="false" @keydown.enter="key" />
      <button type="button" class="eye" :aria-label="t(reveal ? 'control.secret.hide' : 'control.secret.show')" :aria-pressed="reveal" @click="reveal = !reveal"><BIcon :name="reveal ? 'hide' : 'eye'" :size="20" /></button>
    </div>
    <div v-else ref="field" class="field">
      <textarea ref="el" v-model="text" class="well neu-well" :class="{ 'b-scroll-y': multi && (open || !toggle) }" @pointerdown="press(true)" @focus="enter" @blur="press(false)" :aria-label="label" :rows="rows" :placeholder="placeholder" :spellcheck="multi" @keydown.enter="key" />
    </div>
    <BFoldToggle v-if="toggle" v-model="open" class="fold" />
  </div>
</template>
<style scoped>
.box{width:100%}
.field{position:relative}
.well{display:block;width:100%;box-sizing:border-box;resize:none;border-radius:var(--r-control);padding:14px;font:var(--fs-body)/1.4 var(--font-sans)}
.well::placeholder{color:var(--ink-muted)}
.multi .well:not(.b-scroll-y){overflow:hidden}
.multi .well{scrollbar-gutter:stable;transition:height var(--dur-slow) var(--ease-in-out)}
.toggle .field::after{content:'';opacity:0;position:absolute;inset:auto 1px 1px;height:40px;border-bottom-left-radius:var(--r-control);border-bottom-right-radius:var(--r-control);background:linear-gradient(transparent,var(--field));pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out)}
.toggle:not(.open) .field::after{opacity:1}
.toggle:not(.open) .field:focus-within::after{opacity:0}
.fold{margin:2px -10px 0 auto}
.secret{padding-right:52px;letter-spacing:.04em}
.eye{position:absolute;right:4px;top:50%;translate:0 -50%;display:grid;place-items:center;width:var(--touch);height:var(--touch);border:0;border-radius:50%;background:none;color:var(--ink-muted);cursor:pointer;transition:color var(--dur-fast) ease}
.eye[aria-pressed=true]{color:var(--tint-ink)}
@media (hover:hover){.eye:hover{color:var(--ink)}}
</style>
