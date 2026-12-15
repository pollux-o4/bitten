<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BCellField } from '@bitten/ui';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { NODE } from '../lib/comfyLook';
import { parseOption } from '../lib/options';

/**
 * WF-003 편집: 지도 칸 그 자리에서 고친다(ComfyUI 캔버스처럼). 칸의 값 상자 위에 같은 자리·크기로 BCellField를 겹쳐
 * 별도 카드 없이 칸 자체가 입력이 된다. 값은 값 패널과 같은 것을 고친다(한 원본).
 * 칸을 따라간다: 지도를 옮기거나 확대해도 매 프레임 칸의 화면 위치·배율에 다시 맞춘다(카메라를 몰라도 된다).
 * 닫기: 바깥 누르기 · Esc · Enter(한 줄 칸) · ⌘/Ctrl+Enter.
 */
const props = defineProps<{ option: WorkflowOptionDto; label: string; cell: SVGGElement }>();
const value = defineModel<unknown>({ required: true });
const emit = defineEmits<{ close: [] }>();

const choices = props.option.choices ?? [];
const kind = choices.length ? 'pick' : props.cell.classList.contains('wg-textarea') ? 'area' : 'line';
const root = ref<HTMLElement>();
/** 값 상자의 화면 자리(뷰포트 기준, position:fixed)와 배율(화면 px / 그래프 단위). */
const at = ref({ left: 0, top: 0, width: 0, height: 0, scale: 1 });
let frame = 0;

function follow() {
  const box = props.cell.querySelector<SVGGraphicsElement>('.frame');
  if (!props.cell.isConnected || !box) return emit('close');
  const r = box.getBoundingClientRect();
  const p = at.value;
  if (p.left !== r.left || p.top !== r.top || p.width !== r.width || p.height !== r.height)
    at.value = {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      scale: r.height / (box.getBBox().height || 1),
    };
  frame = requestAnimationFrame(follow);
}

/** 글·숫자는 입력마다 값에 반영(숫자는 읽히는 것만). 고르기는 찾기 글만 바뀐다. */
const draft = ref(kind === 'pick' || value.value == null ? '' : String(value.value));
const text = computed({
  get: () => draft.value,
  set: (raw: string) => {
    draft.value = raw;
    if (kind === 'pick') return;
    const next = parseOption(props.option.kind, raw);
    if (next !== undefined) value.value = next;
  },
});
function choose(v: string) {
  value.value = v;
  emit('close');
}
function outside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) emit('close');
}
onMounted(() => {
  follow();
  document.addEventListener('pointerdown', outside, true);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  document.removeEventListener('pointerdown', outside, true);
});
const colors = { bg: NODE.widget, ink: NODE.text, dim: NODE.dim };
const style = computed(() => ({
  left: `${at.value.left}px`,
  top: `${at.value.top}px`,
  width: `${at.value.width}px`,
  height: `${at.value.height}px`,
}));
</script>
<template>
  <div ref="root" class="cell-edit" :style="style">
    <BCellField v-model="text" :label="label" :kind="kind" :scale="at.scale" :name="option.input" :options="choices" :current="String(value ?? '')"
      :numeric="option.kind === 'number'" :colors="colors" @choose="choose" @done="emit('close')" />
  </div>
</template>
<style scoped>
.cell-edit{position:fixed;z-index:30}
</style>
