<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import OptionField from './OptionField.vue';

/**
 * WF-003 편집: 지도 칸을 누르면 그 칸 자리에 뜨는 입력 카드. 값은 값 패널과 같은 것을 고친다(한 원본).
 * 칸을 따라간다: 지도를 옮기거나 확대해도 매 프레임 칸의 화면 위치에 다시 붙는다(카메라를 몰라도 된다).
 * 닫기: 바깥 누르기 · Esc · Enter(한 줄 칸) · ⌘/Ctrl+Enter. 키는 편집 단축키(Esc = 편집 취소, 화살표 = 노드 옮기기)로 새지 않는다.
 */
const props = defineProps<{ option: WorkflowOptionDto; label: string; cell: SVGGElement; within: HTMLElement }>();
const value = defineModel<unknown>({ required: true });
const emit = defineEmits<{ close: [] }>();

/** 카드 안쪽 여백만큼 칸 바깥으로 넓혀 입력 상자가 원래 칸 자리에 오게 한다. */
const PAD = 10;
const MIN_W = 280;
const card = ref<HTMLElement>();
const at = ref({ left: 0, top: 0, width: MIN_W });
let frame = 0;

function follow() {
  if (!props.cell.isConnected) return emit('close');
  const c = props.cell.getBoundingClientRect();
  const box = props.within.getBoundingClientRect();
  const width = Math.min(Math.max(c.width + PAD * 2, MIN_W), box.width - 16);
  const h = card.value?.offsetHeight ?? 0;
  const left = Math.min(Math.max(8, c.left - box.left - PAD), box.width - width - 8);
  const top = Math.min(Math.max(8, c.top - box.top - PAD), Math.max(8, box.height - h - 8));
  const p = at.value;
  if (p.left !== left || p.top !== top || p.width !== width) at.value = { left, top, width };
  frame = requestAnimationFrame(follow);
}
function outside(e: PointerEvent) {
  if (!card.value?.contains(e.target as Node)) emit('close');
}
function key(e: KeyboardEvent) {
  e.stopPropagation();
  if (e.defaultPrevented) return;
  // 여러 줄 글 칸(프롬프트)만 Enter가 줄바꿈, 한 줄 칸은 Enter = 끝. ⌘/Ctrl+Enter는 어디서나 끝.
  const multiline = props.cell.classList.contains('wg-textarea');
  const done = e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!multiline && !e.shiftKey));
  if (e.key === 'Escape' || done) {
    e.preventDefault();
    emit('close');
  }
}
onMounted(async () => {
  follow();
  document.addEventListener('pointerdown', outside, true);
  await nextTick();
  const el = card.value;
  // 고르기 칸은 목록을 바로 펼치고, 글·숫자 칸은 값을 고른 채 커서를 둔다.
  const combo = el?.querySelector<HTMLButtonElement>('.combo__value');
  if (combo) return combo.click();
  const input = el?.querySelector<HTMLInputElement | HTMLTextAreaElement>('textarea, input');
  input?.focus({ preventScroll: true });
  input?.select();
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  document.removeEventListener('pointerdown', outside, true);
});
</script>
<template>
  <div ref="card" class="inline-edit glass solid" data-theme="dark" role="dialog" :aria-label="label"
    :style="{ left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px` }" @keydown="key">
    <OptionField v-model="value" :option="option" :label="label" />
  </div>
</template>
<style scoped>
/* 늘 어두운 노드 캔버스 위라 어두운 재질(data-theme)로 노드와 한 몸처럼 뜬다. 뒤 칸의 옛 값이 비쳐 겹쳐 읽히지 않게 불투명(glass solid). */
/* 칸 자리에서 피어나 커진다(작은 칸 → 카드). 시작점은 왼쪽 위: 입력 상자가 원래 칸에서 자란다. */
.inline-edit{position:absolute;z-index:4;padding:10px;border-radius:var(--r-control);transform-origin:top left;animation:bloom var(--dur-fast) var(--ease-out)}
@keyframes bloom{from{opacity:0;transform:scale(.96)}}
</style>
