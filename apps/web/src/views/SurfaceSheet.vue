<script setup lang="ts">
// WF-004 · ADR-0033: 엔진 화면에 떠 있는 확장 대화창을 bitten 시트로 비춘다(맨 위 층 하나).
import type { SurfaceNodeDto } from '@bitten/contracts';
import { BModalSheet, t } from '@bitten/ui';
import { computed } from 'vue';
import { wordsOf } from '../lib/surfaceKind';
import SurfaceNode from './SurfaceNode.vue';

const props = defineProps<{ layers: readonly SurfaceNodeDto[]; busy: boolean }>();
const emit = defineEmits<{
  touch: [event: { id: number; type: 'click' | 'input' | 'close'; value?: string | boolean }];
}>();

const top = computed(() => props.layers.at(-1));
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'legend']);
/** 첫 제목 요소의 글. */
function heading(n: SurfaceNodeDto): string | undefined {
  if (HEADINGS.has(n.tag)) return wordsOf(n) || undefined;
  for (const k of n.kids ?? []) {
    const h = typeof k === 'string' ? undefined : heading(k);
    if (h) return h;
  }
  return undefined;
}
const title = computed(() => {
  const n = top.value;
  const label = n?.attrs?.['aria-label'];
  return (typeof label === 'string' && label) || (n && heading(n)) || t('workflow.surface.title');
});
</script>
<template>
  <BModalSheet v-if="top" :key="top.id" :title="title" :close-label="t('workflow.surface.close')" :aria-busy="busy" @close="emit('touch', { id: top.id, type: 'close' })">
    <SurfaceNode :node="top" :busy="busy" class="surface" @touch="emit('touch', $event)" />
  </BModalSheet>
</template>
<style scoped>
.surface{padding-bottom:4px}
.surface:deep(.s-box:empty){display:none}
</style>
