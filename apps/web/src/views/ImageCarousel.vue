<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BRail, BToggle, t } from '@bitten/ui';
import { currentOf, type ImageCard } from '../lib/options';
import OptionField from './OptionField.vue';

/**
 * CUS-001 이미지 여러 개: 넘기는 카드 줄(폭 규칙은 BRail·UI-007).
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
  <BRail class="carousel" :items="cards" :item-key="(c) => c.option.key" :label="t('custom.run.images')">
    <template #default="{ item: c }">
      <div class="card" :class="{ off: off.has(c.option.key) }">
        <div v-if="c.toggle" class="head">
          <span class="name">{{ labels[c.toggle.key] }}</span>
          <span class="state">{{ t(off.has(c.option.key) ? 'custom.setup.groupOff' : 'custom.setup.groupOn') }}</span>
          <BToggle class="switch" :model-value="currentOf(c.toggle, values) !== false" :label="labels[c.toggle.key] ?? ''"
            @update:model-value="(on: boolean) => emit('edit', c.toggle?.key ?? '', on)" />
        </div>
        <div class="body" :inert="off.has(c.option.key)">
          <OptionField :model-value="values[c.option.key]" :option="c.option" :label="labels[c.option.key]" @update:model-value="(v: unknown) => emit('edit', c.option.key, v)" />
        </div>
      </div>
    </template>
  </BRail>
</template>
<style scoped>
.carousel{grid-column:1/-1}
.card{display:grid;gap:8px;align-content:start;min-width:0}
/* 이름·상태는 위아래 두 줄, 스위치는 오른쪽 고정: 이름이 길어도 스위치가 밀리거나 잘리지 않는다. */
.head{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'name switch' 'state switch';align-items:center;column-gap:8px;min-height:var(--touch);padding-inline:4px}
.name{grid-area:name;font-size:var(--fs-footnote);font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.state{grid-area:state;font-size:var(--fs-caption);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.switch{grid-area:switch}
.body{transition:opacity var(--dur-fast) ease,filter var(--dur-fast) ease}
.off .body{opacity:.4;filter:grayscale(1)}
@media (prefers-reduced-motion:reduce){.body{transition:none}}
</style>
