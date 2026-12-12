<script setup lang="ts">
import type { WorkflowGroupDto } from '@bitten/contracts';
import { BChip, t } from '@bitten/ui';
import { ref } from 'vue';

/** WF-002 그래프 보기: 단계 묶음을 왼쪽→오른쪽으로. 노드가 많은 묶음(folded)은 접어 두고 누르면 펼친다. */
defineProps<{ groups: readonly WorkflowGroupDto[] }>();
const unfolded = ref(new Set<string>());
function toggle(stage: string) {
  const next = new Set(unfolded.value);
  if (!next.delete(stage)) next.add(stage);
  unfolded.value = next;
}
</script>
<template>
  <div class="flow b-scroll-x" role="list" :aria-label="t('workflow.graph.stages')">
    <div v-for="g in groups" :key="g.stage" class="stage" role="listitem" :style="{ '--stage': g.color }">
      <b>{{ g.title }}</b>
      <template v-if="!g.folded || unfolded.has(g.stage)">
        <span v-for="n in g.nodes" :key="n.id" class="node">{{ n.type }}<small>#{{ n.id }}</small></span>
      </template>
      <BChip v-if="g.folded" :pressed="unfolded.has(g.stage)" @toggle="toggle(g.stage)">
        {{ unfolded.has(g.stage) ? t('control.fold.less') : t('workflow.graph.nodes', { count: g.nodes.length }) }}
      </BChip>
    </div>
  </div>
  <p class="b-meta">{{ t('workflow.graph.note') }}</p>
</template>
<style scoped>
.flow{display:flex;gap:10px;align-items:flex-start;padding-bottom:4px}
.stage{flex:none;display:grid;gap:6px;min-width:140px;padding:10px;border-radius:var(--r-control);border-top:3px solid var(--stage);background:var(--canvas)}
.stage b{font-size:var(--fs-footnote)}
.node{display:flex;justify-content:space-between;gap:8px;font-size:var(--fs-caption)}
.node small{color:var(--ink-muted)}
</style>
