<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BIcon, BInfo, BPressButton, BSheet, t, useModal } from '@bitten/ui';
import { nextTick, ref, watch } from 'vue';
import { inputName } from '../lib/options';
import NodeFields from './NodeFields.vue';

/**
 * WF-002 노드 시트(좁은 화면): 지도에서 고른 노드의 값을 지도 바로 아래에서 고친다. 페이지를 오르내리지 않는다.
 * 이전·다음으로 바꿀 수 있는 노드를 차례로 돈다(순서는 값 목록과 같다). Esc·닫기로 닫는다.
 */
const props = defineProps<{
  id: string;
  title: string;
  /** 한 줄 설명(용어집). */
  desc?: string | undefined;
  options: readonly WorkflowOptionDto[];
  index: number;
  total: number;
}>();
const emit = defineEmits<{ step: [delta: 1 | -1]; close: [] }>();
const values = defineModel<Record<string, unknown>>({ required: true });
const body = ref<HTMLElement>();
const label = (o: WorkflowOptionDto) => inputName(o.input);

watch(
  () => props.id,
  async () => {
    await nextTick();
    body.value?.scrollTo({ top: 0 });
    body.value?.focus({ preventScroll: true });
  },
  { immediate: true },
);
// 지도와 함께 쓰는 비모달 시트: Esc만 맨 위 규칙을 따른다(뷰어가 위에 있으면 뷰어가 먼저 닫힌다).
useModal(body, { close: () => emit('close'), trap: false });
</script>
<template>
  <BSheet :label="`${title} 값`" class="node-sheet">
    <header class="bar">
      <BPressButton shape="round" label="이전 노드" :disabled="total < 2" @click="emit('step', -1)"><BIcon name="chevron" class="flip" :size="18" /></BPressButton>
      <div class="name">
        <p class="name__row"><b>{{ title }}</b><BInfo v-if="desc" :text="desc" :label="t('workflow.node.about', { name: title })" /></p>
        <small v-if="index >= 0">{{ index + 1 }}/{{ total }}</small>
      </div>
      <BPressButton shape="round" label="다음 노드" :disabled="total < 2" @click="emit('step', 1)"><BIcon name="chevron" :size="18" /></BPressButton>
      <BPressButton shape="round" label="닫기" @click="emit('close')"><BIcon name="close" :size="18" /></BPressButton>
    </header>
    <div ref="body" class="body b-scroll-y" tabindex="-1">
      <NodeFields v-model="values" :options="options" :label-of="label" />
    </div>
  </BSheet>
</template>
<style scoped>
/* 탭 막대 위에 뜬다. 지도가 보이도록 화면의 절반 남짓만 쓴다. */
.node-sheet{position:fixed;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 88px);z-index:30;display:grid;grid-template-rows:auto minmax(0,1fr);max-height:min(52vh,460px)}
.bar{display:flex;align-items:center;gap:6px}
.name{flex:1;min-width:0;margin:0;display:grid;justify-items:center;text-align:center}
.name b{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.name small{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.name__row{display:flex;align-items:center;justify-content:center;gap:4px;min-width:0;margin:0}
.flip{transform:rotate(180deg)}
.body{display:grid;gap:12px;padding:10px 2px 4px;outline:0}
</style>
