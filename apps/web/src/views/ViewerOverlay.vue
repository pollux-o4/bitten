<script setup lang="ts">
import { BIcon, BPressButton, BSheet } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { api } from '../lib/api';
import { ago } from '../lib/format';
import { useBitten } from '../lib/store';

/** 사진 앱식 뷰어. 항상 다크(이미지 영역 검정, DESIGN.md §3). 넘겨도 다시 마운트하지 않는다(IX-04). */
const props = defineProps<{ id: string }>();
const emit = defineEmits<{
  close: [];
  select: [id: string];
  reuse: [prompt: string];
  edit: [id: string];
  hidden: [id: string];
}>();
const { state, favorite, hide } = useBitten();
const asset = computed(() => state.assets.find((a) => a.id === props.id));
const index = computed(() => state.assets.findIndex((a) => a.id === props.id));
const root = ref<HTMLElement>();
const closeBtn = ref<HTMLElement>();
const chrome = ref(true);

const step = (d: number) => {
  const next = state.assets[index.value + d];
  if (next) emit('select', next.id);
};

// 끌기: 가로 = 이전/다음, 아래로 = 닫기(IX-03). 끄는 동안 이미지가 손가락을 따라온다.
const drag = ref({ x: 0, y: 0, on: false });
let start = { x: 0, y: 0, t: 0 };
const down = (e: PointerEvent) => {
  start = { x: e.clientX, y: e.clientY, t: Date.now() };
  drag.value = { x: 0, y: 0, on: true };
};
const move = (e: PointerEvent) => {
  if (!drag.value.on) return;
  const x = e.clientX - start.x;
  const y = e.clientY - start.y;
  drag.value = Math.abs(x) > Math.abs(y) ? { x, y: 0, on: true } : { x: 0, y: Math.max(0, y), on: true };
};
const up = () => {
  const { x, y } = drag.value;
  drag.value = { x: 0, y: 0, on: false };
  if (y > 110) return emit('close');
  if (x < -70) return step(1);
  if (x > 70) return step(-1);
  if (Math.abs(x) < 6 && y < 6 && Date.now() - start.t < 250) chrome.value = !chrome.value; // 탭 = 정보 숨기기/보이기
};
const imgStyle = computed(() => ({
  transform: `translate(${drag.value.x}px, ${drag.value.y}px) scale(${1 - drag.value.y / 1600})`,
  transition: drag.value.on ? 'none' : undefined,
}));
const backdrop = computed(() => ({ opacity: 1 - Math.min(drag.value.y / 400, 0.6) }));

// 포커스를 대화상자 안에 가두고 닫히면 원래 자리로 돌려준다(IX-19).
let before: Element | null = null;
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') emit('close');
  else if (e.key === 'ArrowRight') step(1);
  else if (e.key === 'ArrowLeft') step(-1);
  else if (e.key === 'Tab' && root.value) {
    const f = [...root.value.querySelectorAll<HTMLElement>('button,a[href]')];
    const first = f[0];
    const last = f[f.length - 1];
    if (document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  }
};
onMounted(() => {
  before = document.activeElement;
  closeBtn.value?.focus();
  addEventListener('keydown', onKey);
  document.documentElement.style.overflow = 'hidden';
});
onUnmounted(() => {
  removeEventListener('keydown', onKey);
  document.documentElement.style.overflow = '';
  (before as HTMLElement | null)?.focus?.();
});
async function remove() {
  await hide(props.id);
  emit('hidden', props.id);
}
</script>
<template>
  <div v-if="asset" ref="root" class="viewer" data-theme="dark" role="dialog" aria-modal="true" aria-label="이미지 보기">
    <div class="bg" :style="backdrop" />
    <header class="top" :class="{ off: !chrome }">
      <span class="count">{{ index + 1 }} / {{ state.assets.length }}</span>
      <button ref="closeBtn" class="close" type="button" aria-label="닫기" @click="emit('close')"><BIcon name="close" :size="20" /></button>
    </header>
    <div class="stage" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
      <img :key="asset.id" :src="api.fileUrl(asset.id)" :alt="asset.prompt" :style="imgStyle" draggable="false" />
    </div>
    <Transition name="v-rise">
      <BSheet v-show="chrome" label="이미지 정보" class="sheet">
        <p class="prompt">{{ asset.prompt }}</p>
        <p class="meta"><template v-if="asset.task">{{ state.tasks.find((t) => t.id === asset?.task)?.label ?? asset.task }} · </template>{{ asset.model }} · {{ asset.width }}×{{ asset.height }} · seed {{ asset.seed }} · {{ ago(asset.createdAt) }}</p>
        <div class="actions">
          <BPressButton variant="on-glass" shape="round" :label="asset.favorite ? '즐겨찾기 해제' : '즐겨찾기'" :aria-pressed="asset.favorite" :class="{ fav: asset.favorite }" @click="favorite(asset)">
            <BIcon name="heart" :filled="asset.favorite" />
          </BPressButton>
          <BPressButton variant="primary" class="reuse" @click="emit('reuse', asset.prompt)"><BIcon name="redo" :size="18" />이 프롬프트로</BPressButton>
          <BPressButton v-if="state.tasks.length" variant="on-glass" class="edit" @click="emit('edit', asset.id)"><BIcon name="sparkles" :size="18" />편집</BPressButton>
          <a class="dl" :href="api.fileUrl(asset.id)" :download="`bitten-${asset.id}.png`" aria-label="내려받기"><BIcon name="download" /></a>
          <BPressButton variant="on-glass" shape="round" label="숨기기" @click="remove"><BIcon name="hide" /></BPressButton>
        </div>
      </BSheet>
    </Transition>
  </div>
</template>
<style scoped>
.viewer{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;color:var(--ink);touch-action:none}
.bg{position:absolute;inset:0;background:#000}
.top{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) 12px 6px 20px;transition:opacity var(--dur-base)}
.top.off,.sheet[style*='none']{opacity:0}
.count{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.close{width:40px;height:40px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--glass-edge);background:var(--glass-fill);backdrop-filter:var(--glass-blur);-webkit-backdrop-filter:var(--glass-blur);color:var(--ink);cursor:pointer;transition:transform var(--dur-fast) var(--spring)}
.close:active,.dl:active{transform:scale(.92)}
.stage{position:relative;flex:1;min-height:0;display:grid;place-items:center;overflow:hidden;cursor:grab}
.stage img{max-width:100%;max-height:100%;object-fit:contain;user-select:none;transition:transform var(--dur-base) var(--spring)}
.sheet{position:relative;margin:0 12px calc(12px + env(safe-area-inset-bottom));max-width:560px;width:calc(100% - 24px);align-self:center;box-sizing:border-box}
.prompt{margin:0 0 4px;font-weight:600;line-height:1.35}
.meta{margin:0 0 14px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.actions{display:flex;gap:10px;align-items:center}
.reuse{flex:1}
.fav{color:var(--danger)}
.dl{width:var(--touch);height:var(--touch);flex:none;display:grid;place-items:center;border-radius:50%;border:1px solid var(--glass-edge);color:var(--ink);transition:transform var(--dur-fast) var(--spring)}
</style>
