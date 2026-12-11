<script setup lang="ts">
import type { JobDto, WorkflowOptionDto } from '@bitten/contracts';
import { BDetentSheet, BDisclosure, BError, BIcon, BInfo, BPressButton, type Detent, t, useHeight } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import { inputName } from '../lib/options';
import type { WorkflowNote } from '../lib/workflowNotes';
import type { Section } from '../lib/workflowSections';
import ComfyEdit from './ComfyEdit.vue';
import NodeFields from './NodeFields.vue';
import WorkflowGuide from './WorkflowGuide.vue';
import WorkflowRunStatus from './WorkflowRunStatus.vue';
import WorkflowValues from './WorkflowValues.vue';

/**
 * WF-002 실행 값 인스펙터: 캔버스 위에 떠서 이번 실행 값을 정하고 실행한다. 지도와 값을 두 번 보이지 않는다.
 * 노드를 고르지 않으면 개요(주요 값 → 묶음별 값 → 안내), 고르면 그 노드의 값만 보인다(이전·다음으로 차례로 돈다).
 * 넓은 화면은 캔버스 옆 떠 있는 패널, 좁은 화면은 세 멈춤(살짝·반·전체) 바텀시트. 실행 줄은 머리에 있어 어느 높이에서도 닿는다.
 * 접기(folded): 머리(실행 줄)만 남긴다. 접기 단추·캔버스 빈 곳 누르기로 접고, 단추·노드 고르기·손잡이로 편다.
 */
const props = defineProps<{
  sections: readonly Section[];
  titles: ReadonlyMap<string, string>;
  descs: ReadonlyMap<string, string>;
  notes: readonly WorkflowNote[];
  /** 고른 노드(없으면 개요). */
  node?:
    | {
        id: string;
        title: string;
        desc?: string | undefined;
        options: readonly WorkflowOptionDto[];
        special?: readonly string[];
        index: number;
      }
    | undefined;
  total: number;
  /** 이 워크플로가 있는 ComfyUI 주소와 파일 경로. */
  editor?: string | undefined;
  path?: string | undefined;
  /** 실행할 수 없는 이유(엔진에 없는 노드). */
  blocked?: string | undefined;
  /** 실행할 때 빠지는 노드(설치 안 됨·연결 없음). */
  skipped: readonly string[];
  running: boolean;
  /** 이 워크플로의 지금 작업(도는 중·막 끝남)과 엔진 표시 이름. */
  job?: JobDto | undefined;
  engine?: string | undefined;
  error?: string | undefined;
  /** 넓은 화면: 떠 있는 패널(멈춤 없음). */
  floating: boolean;
}>();
const emit = defineEmits<{
  run: [];
  promote: [];
  step: [delta: 1 | -1];
  close: [];
  cancel: [job: string];
  open: [asset: string];
}>();
const values = defineModel<Record<string, unknown>>({ required: true });
const focus = defineModel<string>('focus', { required: true });
const hover = defineModel<string>('hover', { required: true });
const folded = defineModel<boolean>('folded', { default: false });

const body = ref<HTMLElement>();
const head = ref<HTMLElement>();
const headH = useHeight(head);
const detent = ref<Detent>(0);
/** 시트에서 접으면 살짝 멈춤이 머리 높이로 줄고, 손잡이로 올리면 다시 펴진다. */
watch(folded, (f) => {
  if (f && !props.floating) detent.value = 0;
});
watch(detent, (d) => {
  if (d > 0) folded.value = false;
});
const foldStyle = computed(() => ({ '--head-h': `${headH.value}px` }));
const label = (o: WorkflowOptionDto) => inputName(o.input);

/** 노드를 고르면 그 값이 보이도록 살짝에서 반으로 올리고, 맨 위에서 시작한다. */
watch(
  () => props.node?.id,
  async (id) => {
    if (id) folded.value = false;
    if (id && detent.value === 0) detent.value = 1;
    await nextTick();
    body.value?.scrollTo({ top: 0 });
  },
);
</script>
<template>
  <BDetentSheet v-model:detent="detent" :label="t('workflow.tile.values')" :floating="floating" :class="{ docked: !floating, fold: folded }" :style="foldStyle">
    <form ref="head" class="head" @submit.prevent="emit('run')">
      <Transition name="v-fold" mode="out-in">
        <div v-if="node" :key="node.id" class="title">
          <BPressButton shape="round" :label="t('workflow.sheet.close')" @click="emit('close')"><BIcon name="chevron" class="flip" :size="18" /></BPressButton>
          <p class="name"><b>{{ node.title }}</b><BInfo v-if="node.desc" :text="node.desc" :label="t('workflow.node.about', { name: node.title })" /></p>
          <small v-if="node.index >= 0" class="count">{{ node.index + 1 }}/{{ total }}</small>
          <BPressButton shape="round" label="이전 노드" :disabled="total < 2" @click="emit('step', -1)"><BIcon name="chevron" class="up" :size="18" /></BPressButton>
          <BPressButton shape="round" label="다음 노드" :disabled="total < 2" @click="emit('step', 1)"><BIcon name="chevron" class="down" :size="18" /></BPressButton>
        </div>
        <h2 v-else class="title overview">{{ t('workflow.tile.values') }}</h2>
      </Transition>
      <BPressButton v-if="floating" shape="round" class="fold-btn" :label="t(folded ? 'workflow.panel.unfold' : 'workflow.panel.fold')" :aria-expanded="!folded"
        @click="folded = !folded"><BIcon name="chevron" :class="folded ? 'down' : 'up'" :size="18" /></BPressButton>
      <WorkflowRunStatus v-if="job" class="status" :job="job" :engine="engine ?? ''" @cancel="emit('cancel', $event)" @open="emit('open', $event)" />
      <div class="go">
        <BPressButton variant="secondary" type="button" @click="emit('promote')">커스텀으로</BPressButton>
        <BPressButton variant="primary" type="submit" class="b-go" :loading="running" :disabled="!!blocked">실행</BPressButton>
      </div>
    </form>
    <div ref="body" class="body b-scroll-y" tabindex="-1" :inert="folded && floating ? true : undefined">
      <p v-if="blocked" class="b-err" role="alert">
        <BIcon name="alert" :size="16" />{{ t('workflow.blocked.body', { reason: blocked }) }}
      </p>
      <BError :text="error" />
      <Transition name="v-fold" mode="out-in">
        <div v-if="node" :key="node.id" class="overview">
          <NodeFields v-model="values" :options="node.options" :label-of="label" />
          <ComfyEdit v-if="editor && node.special?.length" :editor="editor" :path="path ?? ''" special />
        </div>
        <div v-else class="overview">
          <WorkflowValues v-model="values" v-model:focus="focus" v-model:hover="hover" :sections="sections" :titles="titles" :descs="descs" />
          <BDisclosure v-if="notes.length" :title="t('workflow.tile.notes')" :count="notes.length"><WorkflowGuide :notes="notes" /></BDisclosure>
          <ComfyEdit v-if="editor" :editor="editor" :path="path ?? ''" />
          <!-- 실행을 막지 않는 참고라 접어 둔다: 값 고치기를 가리지 않고, 궁금할 때만 펼쳐 본다. -->
          <BDisclosure v-if="skipped.length" class="skipped" :title="t('workflow.skipped.title', { count: skipped.length })">
            <ul class="b-meta skipped-list"><li v-for="s in skipped" :key="s">{{ s }}</li></ul>
          </BDisclosure>
        </div>
      </Transition>
    </div>
  </BDetentSheet>
</template>
<style scoped>
/* 시트에서는 손잡이가 제목 역할을 한다: 개요 제목은 읽기 프로그램에만(살짝 높이에서 값 한 줄을 더 보인다). */
.docked .overview.title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.head{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:6px var(--pad-tile) 12px;border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
:not(.docked)>.head{padding-top:var(--pad-tile)}
.title{display:flex;align-items:center;gap:6px;min-height:44px;margin:0;min-width:0}
.overview.title{font-size:var(--fs-title);font-weight:700;letter-spacing:-.01em}
.name{flex:1;min-width:0;margin:0;display:flex;align-items:center;gap:4px}
.name b{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:var(--fs-body)}
.count{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums;padding:0 4px}
.flip{transform:rotate(180deg)}
.up{transform:rotate(-90deg)}
.down{transform:rotate(90deg)}
.head>.title{grid-column:1}
.fold-btn{grid-column:2;grid-row:1;align-self:center}
.status{grid-column:1/-1}
.go{grid-column:1/-1;display:flex;gap:10px}
/* 접기: 떠 있는 카드는 머리 높이로 줄고(높이만 움직여 지도는 그대로), 시트는 살짝 멈춤이 손잡이+머리 높이가 된다. */
/* 펼친 높이는 칸을 채우는 auto라 키워드 보간을 켠다(지원 안 하는 브라우저는 바로 바뀜). */
.dsheet.float{interpolate-size:allow-keywords;transition:height var(--dur-slow) var(--ease-out)}
.dsheet.float.fold{height:var(--head-h)}
.docked.fold.d0{height:calc(var(--touch) - 18px + var(--head-h))}
.body{transition:opacity var(--dur-base) var(--ease-out)}
.fold.float .body{opacity:0}
@media (prefers-reduced-motion: reduce){.dsheet.float,.body{transition:none}}
.go :deep(.b-go){flex:1}
.body{flex:1;min-height:0;display:grid;align-content:start;gap:12px;padding:12px var(--pad-tile) calc(var(--pad-tile) + env(safe-area-inset-bottom));outline:0;overscroll-behavior:contain}
.overview{display:grid;gap:8px}
.skipped-list{margin:0;padding-left:18px;display:grid;gap:4px;overflow-wrap:anywhere}
</style>
