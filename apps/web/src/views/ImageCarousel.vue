<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BToggle, t } from '@bitten/ui';
import { currentOf, type ImageCard } from '../lib/options';
import OptionField from './OptionField.vue';

/**
 * CUS-001 이미지 여러 개: 가로로 넘기는 카드(다음 카드가 살짝 보여 넘길 수 있음을 알린다).
 * 이미지를 거느린 묶음 스위치는 카드 머리에 붙고, 꺼지면 카드는 자리를 지킨 채 흐려진다(화면이 흔들리지 않게).
 */
defineProps<{
  cards: readonly ImageCard<WorkflowOptionDto>[];
  values: Readonly<Record<string, unknown>>;
  labels: Readonly<Record<string, string>>;
  off: ReadonlySet<string>;
}>();
const emit = defineEmits<{ edit: [key: string, value: unknown] }>();
</script>
<template>
  <ul class="carousel b-scroll-x" :aria-label="t('custom.run.images')">
    <li v-for="c in cards" :key="c.option.key" class="card" :class="{ off: off.has(c.option.key) }">
      <div v-if="c.toggle" class="head">
        <span class="name">{{ labels[c.toggle.key] }}</span>
        <span class="state">{{ t(off.has(c.option.key) ? 'custom.setup.groupOff' : 'custom.setup.groupOn') }}</span>
        <BToggle :model-value="currentOf(c.toggle, values) !== false" :label="labels[c.toggle.key] ?? ''"
          @update:model-value="(on: boolean) => emit('edit', c.toggle?.key ?? '', on)" />
      </div>
      <div class="body" :inert="off.has(c.option.key)">
        <OptionField :model-value="values[c.option.key]" :option="c.option" :label="labels[c.option.key]" @update:model-value="(v: unknown) => emit('edit', c.option.key, v)" />
      </div>
    </li>
  </ul>
</template>
<style scoped>
.carousel{grid-column:1/-1;display:grid;grid-auto-flow:column;grid-auto-columns:min(78%,280px);gap:12px;margin:0;padding:0 0 4px;list-style:none;scroll-snap-type:x mandatory;scrollbar-width:none}
.carousel::-webkit-scrollbar{display:none}
.card{scroll-snap-align:start;display:grid;gap:8px;align-content:start;min-width:0}
.head{display:flex;align-items:center;gap:8px;min-height:var(--touch)}
.name{font-size:var(--fs-footnote);font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.state{font-size:var(--fs-caption,12px);color:var(--ink-muted);margin-right:auto;white-space:nowrap}
.body{transition:opacity var(--dur-fast) ease,filter var(--dur-fast) ease}
.off .body{opacity:.4;filter:grayscale(1)}
</style>
