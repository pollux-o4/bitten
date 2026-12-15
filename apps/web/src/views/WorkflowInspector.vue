<script setup lang="ts">
import type { WorkflowOptionDto } from '@bitten/contracts';
import { BDetentSheet, BDisclosure, BError, BIcon, BPressButton, type Detent, t, useHeight } from '@bitten/ui';
import { computed, nextTick, ref, watch } from 'vue';
import type { SelectedNode } from '../lib/nodeSelection';
import { nameOf } from '../lib/options';
import { headParts } from '../lib/panelHead';
import type { WorkflowNote } from '../lib/workflowNotes';
import type { Section } from '../lib/workflowSections';
import ComfyEdit from './ComfyEdit.vue';
import NodeFields from './NodeFields.vue';
import NodeHead from './NodeHead.vue';
import ToolButton from './ToolButton.vue';
import WorkflowGuide from './WorkflowGuide.vue';
import WorkflowValues from './WorkflowValues.vue';

/**
 * WF-002 실행 값 인스펙터: 캔버스 위에 떠서 이번 실행 값을 정하고 실행한다. 지도와 값을 두 번 보이지 않는다.
 * 노드를 고르지 않으면 개요(주요 값 → 묶음별 값 → 안내), 고르면 그 노드의 값만 보인다(이전·다음으로 차례로 돈다).
 * 넓은 화면은 캔버스 옆 떠 있는 패널, 좁은 화면은 세 멈춤(살짝·반·전체) 바텀시트. 실행 줄은 머리에 있어 어느 높이에서도 닿는다.
 * 접기(folded): 떠 있는 패널은 제목과 펼치기만 남긴다(headParts). 접기 단추·캔버스 빈 곳 누르기로 접고, 단추·노드 고르기·손잡이로 편다.
 */
const props = defineProps<{
  sections: readonly Section[];
  titles: ReadonlyMap<string, string>;
  descs: ReadonlyMap<string, string>;
  notes: readonly WorkflowNote[];
  /** 고른 노드(없으면 개요). */
  node?: SelectedNode | undefined;
  total: number;
  /** 이 워크플로가 있는 ComfyUI 주소와 파일 경로. */
  editor?: string | undefined;
  path?: string | undefined;
  /** 실행할 수 없는 이유(엔진에 없는 노드). */
  blocked?: string | undefined;
  /** 실행할 때 빠지는 노드(설치 안 됨·연결 없음). */
  skipped: readonly string[];
  running: boolean;
  error?: string | undefined;
  /** 넓은 화면: 떠 있는 패널(멈춤 없음). */
  floating: boolean;
  /** 커스텀 만드는 중: 두 번 눌러 둘이 생기지 않게 막고 진행을 보인다. */
  promoting?: boolean;
  /** 탭 막대가 없는 상세(좁은 화면): 시트가 화면 아래 끝에 붙는다. */
  edge?: boolean;
  /** 편집 중(WF-003): 값은 워크플로 기본값이 되고, 실행 줄은 내린다(한 번에 한 모드). */
  defaults?: boolean;
}>();
const emit = defineEmits<{
  run: [];
  promote: [];
  step: [delta: 1 | -1];
  close: [];
}>();
defineSlots<{ /** 머리의 실행 상태 줄. */ status?: () => unknown }>();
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
const parts = computed(() => headParts(props.floating, folded.value, props.defaults));
const heading = computed(() => t(props.defaults ? 'workflow.tile.defaults' : 'workflow.tile.values'));
const foldStyle = computed(() => ({ '--head-h': `${headH.value}px` }));
const label = (o: WorkflowOptionDto) => props.node?.labels?.get(o.key) ?? nameOf(o);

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
  <BDetentSheet v-model:detent="detent" :label="heading" :floating="floating" :edge="edge" :class="{ docked: !floating, fold: folded }" :style="foldStyle">
    <form ref="head" class="head" @submit.prevent="emit('run')">
      <Transition name="v-fold" mode="out-in">
        <NodeHead v-if="node" :key="node.id" class="title" :node="node" :total="total" :nav="parts.has('nav')" @close="emit('close')" @step="emit('step', $event)" />
        <h2 v-else class="title overview">{{ heading }}</h2>
      </Transition>
      <BPressButton v-if="parts.has('fold')" shape="round" class="fold-btn" :label="t(folded ? 'workflow.panel.unfold' : 'workflow.panel.fold')" :aria-expanded="!folded"
        @click="folded = !folded"><BIcon name="chevron" :class="folded ? 'down' : 'up'" :size="18" /></BPressButton>
      <div v-if="$slots.status && parts.has('status')" class="status"><slot name="status" /></div>
      <div v-if="parts.has('go')" class="go">
        <ToolButton variant="secondary" icon="home" :label="t('workflow.action.promote')" :loading="promoting" @click="emit('promote')" />
        <BPressButton variant="primary" type="submit" class="b-go" :loading="running" :disabled="!!blocked">{{ t('custom.run.go') }}</BPressButton>
      </div>
    </form>
    <div ref="body" class="body b-scroll-y" tabindex="-1" :inert="folded && floating ? true : undefined">
      <p v-if="blocked" class="b-err" role="alert">
        <BIcon name="alert" :size="16" />{{ t('workflow.blocked.body', { reason: blocked }) }}
      </p>
      <p v-if="defaults" class="b-meta defaults-hint">{{ t('workflow.defaults.hint') }}</p>
      <BError :text="error" />
      <Transition name="v-fold" mode="out-in">
        <div v-if="node" :key="node.id" class="overview">
          <NodeFields v-model="values" :options="node.options" :label-of="label" />
          <ComfyEdit v-if="editor && node.special.length" :editor="editor" :path="path ?? ''" special />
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
.up{transform:rotate(-90deg)}
.down{transform:rotate(90deg)}
.head>.title{grid-column:1}
.fold.float>.head{padding-bottom:var(--pad-tile);border-bottom:0}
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
.go :deep(.b-go){flex:1}
.body{flex:1;min-height:0;display:grid;align-content:start;gap:12px;padding:12px var(--pad-tile) calc(var(--pad-tile) + env(safe-area-inset-bottom));outline:0}
.overview{display:grid;gap:8px}
.skipped-list{margin:0;padding-left:18px;display:grid;gap:4px;overflow-wrap:anywhere}
</style>
