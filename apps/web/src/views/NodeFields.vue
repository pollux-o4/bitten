<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { fieldParts, isWideOption } from '../lib/workflowSections';
import OptionField from './OptionField.vue';

/**
 * 뿌리 요소는 하나로 둔다: 전환(Transition)은 요소 하나만 움직인다.
 * WF-002: 옵션 묶음 하나의 입력 칸 배치(값 목록·노드 시트가 함께 쓴다).
 * 이미지는 썸네일 줄, 짧은 값은 나란한 격자, 자유 글·긴 이름은 한 줄 전체. 칸마다 data-values-node로 노드를 알린다.
 */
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
/* 짧은 값(숫자·스위치·짧은 고르기)은 둘씩 나란히: 칸 최소 150px. 긴 이름·자유 글은 wide로 한 줄 전체. */
.fields{display:grid;gap:12px 14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr))}
/* 이미지 칸: 출처 고르기 한 줄이 들어갈 너비부터 나란히 선다. */
.thumbs{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(min(100%,136px),1fr))}
.parts{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.cell{min-width:0;border-radius:var(--r-control);transition:background var(--dur-fast)}
.cell.on{background:color-mix(in srgb,var(--tint) 12%,transparent)}
.cell.wide{grid-column:1/-1}
</style>
