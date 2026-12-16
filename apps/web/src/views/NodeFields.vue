<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { fieldParts, isWideOption } from '../lib/workflowSections';
import OptionField from './OptionField.vue';

/** WF-002 */
defineProps<{ options: readonly WorkflowOptionDto[]; labelOf: (o: WorkflowOptionDto) => string; focus?: string }>();
const values = defineModel<Record<string, unknown>>({ required: true });
</script>
<template>
  <div class="parts">
    <div v-for="part in fieldParts(options)" :key="part.kind" :class="part.kind">
      <div v-for="o in part.options" :key="o.key" class="cell" :class="{ wide: isWideOption(o), on: focus === o.node }" :data-values-node="o.node">
        <OptionField v-model="values[o.key]" :option="o" :label="labelOf(o)" />
      </div>
    </div>
  </div>
</template>
<style scoped>
.fields{display:grid;gap:12px 14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr))}
.thumbs{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,136px),1fr))}
.parts{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.cell{min-width:0;border-radius:var(--r-control);transition:background var(--dur-fast)}
.cell.on{background:color-mix(in srgb,var(--tint) 12%,transparent)}
.cell.wide{grid-column:1/-1}
</style>
