<script setup lang="ts">
import './neu.css';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useObserved } from '../structure/size';
import BPressButton from './BPressButton.vue';

/**
 * Control: 움푹 들어간 입력 칸(프롬프트). 실제 textarea라 키보드·스크린리더가 그대로 동작한다.
 * rows=1이면 한 줄 칸: Enter는 줄바꿈 대신 enter로 알린다(한글 조합 중 제외).
 * 여러 줄 칸은 글 길이만큼 자라고(8줄 상한), 상한을 넘으면 펼침 단추가 나타나 칸을 화면 60%까지 연다.
 * field-sizing은 Firefox 미지원이라 scrollHeight를 재서 높이를 직접 정한다(높이 전환이 그대로 애니메이션된다).
 */
const props = withDefaults(defineProps<{ placeholder?: string; label: string; rows?: number }>(), { rows: 2 });
const emit = defineEmits<{ enter: [] }>();
const text = defineModel<string>({ required: true });
const el = ref<HTMLTextAreaElement | null>(null);
const field = ref<HTMLElement | null>(null);
const open = ref(false);
const multi = computed(() => props.rows > 1);
const over = ref(false);
/** 내용 높이를 잰 뒤 상한(접힘 8줄 / 펼침 60dvh)까지만 높이를 준다. 잴 때만 전환을 끄므로 화면에는 목표 높이로의 전환만 보인다. */
function fit() {
  const now = el.value;
  if (!now || !multi.value) return;
  const cs = getComputedStyle(now);
  const pad = Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom);
  const line = Number.parseFloat(cs.lineHeight);
  const prev = now.style.height;
  now.style.transition = 'none';
  now.style.height = 'auto';
  const full = now.scrollHeight + now.offsetHeight - now.clientHeight; // 테두리까지(border-box)
  now.style.height = prev;
  void now.offsetHeight;
  now.style.transition = '';
  const min = line * props.rows + pad;
  const cap = open.value ? Math.max(window.innerHeight * 0.6, line * 8 + pad) : line * 8 + pad;
  over.value = full > line * 8 + pad + 1;
  now.style.height = `${Math.max(min, Math.min(full, cap))}px`;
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
const toggle = computed(() => multi.value && (over.value || open.value));
function key(e: KeyboardEvent) {
  if (props.rows !== 1 || e.isComposing) return;
  e.preventDefault();
  emit('enter');
}
</script>
<template>
  <div class="box" :class="{ multi, open, toggle }">
    <div ref="field" class="field">
      <textarea ref="el" v-model="text" class="well neu-well" :class="{ 'b-scroll-y': multi && (open || !toggle) }" @focus="toggle && (open = true)" :aria-label="label" :rows="rows" :placeholder="placeholder" :spellcheck="multi" @keydown.enter="key" />
    </div>
    <BPressButton v-if="toggle" variant="plain" class="fold" :aria-expanded="open" @click="open = !open">
      {{ t(open ? 'well.collapse' : 'well.expand') }}<BIcon name="chevron" :size="14" class="chev" />
    </BPressButton>
  </div>
</template>
<style scoped>
.box{width:100%}
.field{position:relative}
.well{display:block;width:100%;box-sizing:border-box;resize:none;border-radius:var(--r-control);padding:14px;font:var(--fs-body)/1.4 var(--font-sans)}
.well::placeholder{color:var(--ink-muted)}
/* 여러 줄: 내용만큼 자라고 8줄에서 멈춤. 펼치면 화면 높이의 60%까지. 높이 변화는 제자리 재배치 곡선. */
.multi .well{overflow:hidden;scrollbar-gutter:stable;transition:height var(--dur-slow) var(--ease-in-out);overscroll-behavior:contain}
/* 접힌 긴 글: 아래 끝을 칸 바탕색으로 흐려 "더 있음"을 알린다. 편집(포커스) 중에는 걷는다. */
.toggle:not(.open) .field::after{content:'';position:absolute;inset:auto 1px 1px;height:40px;border-bottom-left-radius:var(--r-control);border-bottom-right-radius:var(--r-control);background:linear-gradient(transparent,var(--neu-well));pointer-events:none;transition:opacity var(--dur-fade) var(--ease-out)}
.toggle:not(.open) .field:focus-within::after{opacity:0}
.fold{display:flex;align-items:center;gap:4px;margin:2px -10px 0 auto;padding-inline:10px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.chev{transform:rotate(90deg);transition:transform var(--dur-slow) var(--ease-in-out)}
.open .chev{transform:rotate(-90deg)}
</style>
