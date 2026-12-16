<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BCombo, BToggle, BWell, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { useGen } from '../lib/gen-port';
import { optionLabel, parseOption } from '../lib/options';

/** WF-002 CUS-001 */
const props = defineProps<{ option: WorkflowOptionDto; label?: string | undefined; shut?: number }>();
const value = defineModel<unknown>({ required: true });
const imageField = useGen().imageField;
const label = computed(() => props.label ?? optionLabel(props.option));

const text = computed({
  get: () => (value.value === undefined ? '' : String(value.value)),
  set: (raw: string) => {
    const next = parseOption(props.option.kind, raw);
    if (next !== undefined) value.value = next;
  },
});
const selected = computed({ get: () => String(value.value ?? ''), set: (v: string) => (value.value = v) });
const on = computed({ get: () => value.value === true, set: (b: boolean) => (value.value = b) });
</script>
<template>
  <div class="field" :class="{ inline: option.kind === 'boolean' && !option.choices?.length, wide: option.kind === 'text' || option.kind === 'image' }">
    <component :is="imageField" v-if="option.kind === 'image' && imageField" v-model="value" :option="option" :label="label" />
    <template v-else-if="option.choices?.length">
      <span class="b-label">{{ label }}</span>
      <BCombo v-model="selected" :label="label" :options="option.choices" />
    </template>
    <template v-else-if="option.kind === 'boolean'">
      <span class="b-label">{{ label }}</span><BToggle v-model="on" :label="label" />
    </template>
    <template v-else>
      <span class="b-label">{{ label }}</span>
      <BWell v-if="option.secret" v-model="text" :label="label" secret :placeholder="option.secret === 'set' ? t('control.secret.saved') : ''" />
      <BWell v-else v-model="text" :label="label" :rows="option.kind === 'text' ? 2 : 1" v-bind="shut ? { shut } : {}" />
    </template>
  </div>
</template>
<style scoped>
.field{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0}
.inline{grid-template-columns:minmax(0,1fr) auto;align-items:center;min-height:var(--touch)}
</style>
