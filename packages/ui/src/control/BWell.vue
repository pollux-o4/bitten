<script setup lang="ts">
import './neu.css';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useObserved } from '../measure/size';
import BFoldToggle from './BFoldToggle.vue';
import { contentHeight, foldHeight } from './fold';

/**
 * Control: 움푹 들어간 입력 칸(프롬프트). 실제 textarea라 키보드·스크린리더가 그대로 동작한다.
 * rows=1이면 한 줄 칸: Enter는 줄바꿈 대신 enter로 알린다(한글 조합 중 제외).
 * 여러 줄 칸은 글 길이만큼 자라고(8줄 상한), 상한을 넘으면 펼침 단추가 나타나 칸을 화면 60%까지 연다.
 * secret이면 한 줄 비밀 칸(API 키): 글자를 가리고 눈 단추로 잠깐 보인다. 비밀번호 관리자 자동 채움은 막는다.
 * field-sizing은 Firefox 미지원이라 숨은 거울 칸으로 재서 높이를 직접 정한다(높이 전환이 그대로 애니메이션된다).
 */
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
/** 거울 칸으로 잰 글 높이에 접기 규칙(foldHeight)을 적용한다. 실제 칸은 목표 높이로 한 번만 바뀌어 전환만 보인다. */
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
// 접힌 시트 안에서 처음 그려지면 폭이 0이라 잘못 잰다: 칸의 폭이 바뀔 때마다 다시 잰다(높이 변화는 무시해 자기 순환 없음).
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
/* 접힌 칸은 안쪽 스크롤이 없다(휠은 바깥 칸으로). 펼치면 b-scroll-y가 안쪽 스크롤을 연다. */
.multi .well:not(.b-scroll-y){overflow:hidden}
/* 여러 줄: 내용만큼 자라고 shut줄(기본 8)에서 멈춤. 펼치면 화면 높이의 60%까지. 높이 변화는 제자리 재배치 곡선. */
.multi .well{scrollbar-gutter:stable;transition:height var(--dur-slow) var(--ease-in-out)}
/* 접힌 긴 글: 아래 끝을 칸 바탕색으로 흐려 "더 있음"을 알린다. 편집(포커스) 중에는 걷는다. */
.toggle .field::after{content:'';opacity:0;position:absolute;inset:auto 1px 1px;height:40px;border-bottom-left-radius:var(--r-control);border-bottom-right-radius:var(--r-control);background:linear-gradient(transparent,var(--field));pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out)}
.toggle:not(.open) .field::after{opacity:1}
.toggle:not(.open) .field:focus-within::after{opacity:0}
.fold{margin:2px -10px 0 auto}
.secret{padding-right:52px;letter-spacing:.04em}
.eye{position:absolute;right:4px;top:50%;translate:0 -50%;display:grid;place-items:center;width:var(--touch);height:var(--touch);border:0;border-radius:50%;background:none;color:var(--ink-muted);cursor:pointer;transition:color var(--dur-fast) ease}
.eye[aria-pressed=true]{color:var(--tint-ink)}
@media (hover:hover){.eye:hover{color:var(--ink)}}
</style>
