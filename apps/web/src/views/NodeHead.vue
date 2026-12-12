<script setup lang="ts">
import { BIcon, BInfo, BPressButton, t } from '@bitten/ui';
import type { SelectedNode } from '../lib/nodeSelection';

/** WF-002 고른 노드의 머리: 개요로 돌아가기 · 이름과 설명 · 값 목록 순서로 이전·다음. */
defineProps<{ node: SelectedNode; total: number }>();
const emit = defineEmits<{ close: []; step: [delta: 1 | -1] }>();
</script>
<template>
  <div>
    <BPressButton shape="round" :label="t('workflow.sheet.close')" @click="emit('close')"><BIcon name="chevron" class="flip" :size="18" /></BPressButton>
    <p class="name"><b>{{ node.label }}</b><BInfo v-if="node.desc" :text="node.desc" :label="t('workflow.node.about', { name: node.label })" /></p>
    <small v-if="node.at >= 0" class="count">{{ node.at + 1 }}/{{ total }}</small>
    <BPressButton shape="round" :label="t('node.nav.prev')" :disabled="total < 2" @click="emit('step', -1)"><BIcon name="chevron" class="up" :size="18" /></BPressButton>
    <BPressButton shape="round" :label="t('node.nav.next')" :disabled="total < 2" @click="emit('step', 1)"><BIcon name="chevron" class="down" :size="18" /></BPressButton>
  </div>
</template>
<style scoped>
.name{flex:1;min-width:0;margin:0;display:flex;align-items:center;gap:4px}
.name b{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--fs-body)}
.count{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums;padding:0 4px}
.flip{transform:rotate(180deg)}
.up{transform:rotate(-90deg)}
.down{transform:rotate(90deg)}
</style>
