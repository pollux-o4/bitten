<script setup lang="ts">
import { BPressButton, BSheet } from '@bitten/ui';
import { computed, onMounted, onUnmounted } from 'vue';
import { api } from '../lib/api';
import { ago } from '../lib/format';
import { useBitten } from '../lib/store';

const props = defineProps<{ id: string }>();
const emit = defineEmits<{ close: []; reuse: [prompt: string]; hidden: [id: string] }>();
const { state, favorite, hide } = useBitten();
const asset = computed(() => state.assets.find((a) => a.id === props.id));
const index = computed(() => state.assets.findIndex((a) => a.id === props.id));
const step = (d: number) => {
  const next = state.assets[index.value + d];
  if (next)
    emit('close'), queueMicrotask(() => window.dispatchEvent(new CustomEvent('bitten:open', { detail: next.id })));
};
const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape') emit('close');
  if (e.key === 'ArrowRight') step(1);
  if (e.key === 'ArrowLeft') step(-1);
};
onMounted(() => addEventListener('keydown', onKey));
onUnmounted(() => removeEventListener('keydown', onKey));
async function remove() {
  await hide(props.id);
  emit('hidden', props.id);
}
</script>
<template>
  <div v-if="asset" class="viewer" role="dialog" aria-modal="true" aria-label="이미지 보기">
    <button class="close" type="button" aria-label="닫기" @click="emit('close')">✕</button>
    <img :src="api.fileUrl(asset.id)" :alt="asset.prompt" />
    <BSheet label="이미지 정보" class="sheet">
      <p class="prompt">{{ asset.prompt }}</p>
      <p class="meta">{{ asset.model }} · {{ asset.width }}×{{ asset.height }} · seed {{ asset.seed }} · {{ ago(asset.createdAt) }}</p>
      <div class="actions">
        <BPressButton variant="on-glass" shape="round" :label="asset.favorite ? '즐겨찾기 해제' : '즐겨찾기'" :aria-pressed="asset.favorite" @click="favorite(asset)">{{ asset.favorite ? '♥' : '♡' }}</BPressButton>
        <BPressButton variant="primary" @click="emit('reuse', asset.prompt)">↻ 이 프롬프트로</BPressButton>
        <a class="dl" :href="api.fileUrl(asset.id)" :download="`bitten-${asset.id}.png`" aria-label="내려받기">↓</a>
        <BPressButton variant="on-glass" shape="round" label="숨기기" @click="remove">⌫</BPressButton>
      </div>
    </BSheet>
  </div>
</template>
<style scoped>
.viewer{position:fixed;inset:0;z-index:20;background:#000;display:flex;flex-direction:column}
.viewer img{flex:1;min-height:0;width:100%;object-fit:contain}
.close{position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;z-index:1;width:var(--touch);height:var(--touch);border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.35);color:#fff;font-size:16px;cursor:pointer}
.sheet{margin:0 8px calc(8px + env(safe-area-inset-bottom))}
.prompt{margin:0 0 4px;font-weight:600}
.meta{margin:0 0 12px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.actions{display:flex;gap:8px;justify-content:space-between;align-items:center}
.dl{width:var(--touch);height:var(--touch);display:grid;place-items:center;border-radius:50%;border:1px solid var(--glass-edge);color:var(--ink);text-decoration:none}
</style>
