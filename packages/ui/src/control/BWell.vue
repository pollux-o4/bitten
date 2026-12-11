<script setup lang="ts">
import './neu.css';
import { computed, ref } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useOverflow } from '../structure/size';
import BPressButton from './BPressButton.vue';

/**
 * Control: 움푹 들어간 입력 칸(프롬프트). 실제 textarea라 키보드·스크린리더가 그대로 동작한다.
 * rows=1이면 한 줄 칸: Enter는 줄바꿈 대신 enter로 알린다(한글 조합 중 제외).
 * 여러 줄 칸은 글 길이만큼 자라고(field-sizing), 상한을 넘으면 펼침 단추가 나타나 칸을 크게 연다.
 */
const props = withDefaults(defineProps<{ placeholder?: string; label: string; rows?: number }>(), { rows: 2 });
const emit = defineEmits<{ enter: [] }>();
const text = defineModel<string>({ required: true });
const el = ref<HTMLTextAreaElement | null>(null);
const open = ref(false);
const multi = computed(() => props.rows > 1);
const { over } = useOverflow(el);
const toggle = computed(() => multi.value && (over.value || open.value));
function key(e: KeyboardEvent) {
  if (props.rows !== 1 || e.isComposing) return;
  e.preventDefault();
  emit('enter');
}
</script>
<template>
  <div class="box" :class="{ multi, open, toggle }" :style="{ '--rows': rows }">
    <textarea ref="el" v-model="text" class="well neu-well" :class="{ 'b-scroll-y': multi }" :aria-label="label" :rows="rows" :placeholder="placeholder" :spellcheck="multi" @keydown.enter="key" />
    <BPressButton v-if="toggle" shape="round" variant="plain" class="fold" :label="t(open ? 'well.collapse' : 'well.expand')" :aria-expanded="open" @click="open = !open">
      <BIcon name="chevron" :size="16" class="chev" />
    </BPressButton>
  </div>
</template>
<style scoped>
.box{position:relative;width:100%}
.well{display:block;width:100%;box-sizing:border-box;resize:none;border-radius:var(--r-control);padding:14px;font:var(--fs-body)/1.4 var(--font-sans)}
.well::placeholder{color:var(--ink-muted)}
/* 여러 줄: 내용만큼 자라고 8줄에서 멈춤. 펼치면 화면 높이의 60%까지. 높이 변화는 제자리 재배치 곡선. */
.multi .well{field-sizing:content;min-height:calc(1.4em * var(--rows) + 28px);max-height:calc(1.4em * 8 + 28px);transition:max-height var(--dur-base) var(--ease-in-out);overscroll-behavior:contain}
.multi.open .well{max-height:60dvh}
.toggle .well{padding-right:44px}
@media (pointer:fine){.multi .well{resize:vertical}}
.fold{position:absolute;right:4px;bottom:4px;color:var(--ink-muted)}
.chev{transform:rotate(90deg);transition:transform var(--dur-base) var(--ease-in-out)}
.open .chev{transform:rotate(-90deg)}
</style>
