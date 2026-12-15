<script setup lang="ts">
import { BIcon, BInfo, BPressButton, t } from '@bitten/ui';
import type { SelectedNode } from '../lib/nodeSelection';

/**
 * WF-002 고른 노드의 머리: 개요로 돌아가기 · 이름과 설명 · 값 목록 순서로 이전·다음.
 * 이전·다음은 좌우 화살표와 순번을 한 덩어리(‹ 3/14 ›)로 묶어, 위아래 화살표인 패널 접기와 모양이 겹치지 않는다.
 */
defineProps<{ node: SelectedNode; total: number; nav?: boolean }>();
const emit = defineEmits<{ close: []; step: [delta: 1 | -1] }>();
</script>
<template>
  <div>
    <BPressButton shape="round" :label="t('workflow.sheet.close')" @click="emit('close')"><BIcon name="back" :size="18" /></BPressButton>
    <p class="name"><b>{{ node.label }}</b><BInfo v-if="node.desc" :text="node.desc" :label="t('workflow.node.about', { name: node.label })" /></p>
    <div v-if="nav !== false && total > 1" class="step" role="group" :aria-label="t('node.nav.prev') + ' · ' + t('node.nav.next')">
      <BPressButton variant="plain" class="arrow" :label="t('node.nav.prev')" @click="emit('step', -1)"><BIcon name="chevron" class="flip" :size="16" /></BPressButton>
      <small v-if="node.at >= 0" class="count">{{ node.at + 1 }}/{{ total }}</small>
      <BPressButton variant="plain" class="arrow" :label="t('node.nav.next')" @click="emit('step', 1)"><BIcon name="chevron" :size="16" /></BPressButton>
    </div>
  </div>
</template>
<style scoped>
.name{flex:1;min-width:0;margin:0;display:flex;align-items:center;gap:4px}
.name b{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--fs-body)}
.step{flex:none;display:flex;align-items:center;height:36px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 6%,transparent)}
.arrow{width:36px;height:36px;min-width:36px;padding:0;border-radius:var(--r-pill);color:var(--ink)}
.count{min-width:3.2em;text-align:center;font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.flip{transform:rotate(180deg)}
</style>
