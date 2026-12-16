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
import NodeActions from './NodeActions.vue';
import NodeFields from './NodeFields.vue';
import NodeHead from './NodeHead.vue';
import ToolButton from './ToolButton.vue';
import WorkflowGuide from './WorkflowGuide.vue';
import WorkflowValues from './WorkflowValues.vue';

const props = defineProps<{
  sections: readonly Section[];
  titles: ReadonlyMap<string, string>;
  descs: ReadonlyMap<string, string>;
  notes: readonly WorkflowNote[];
  node?: SelectedNode | undefined;
  total: number;
  editor?: string | undefined;
  path?: string | undefined;
  blocked?: string | undefined;
  skipped: readonly string[];
  running: boolean;
  error?: string | undefined;
  floating: boolean;
  promoting?: boolean;
  edge?: boolean;
  /** WF-004: 누르는 중인 단추·실패한 단추. */
  acting?: string | undefined;
  actError?: { action: string; text: string } | undefined;
}>();
const emit = defineEmits<{
  run: [];
  promote: [];
  step: [delta: 1 | -1];
  close: [];
  act: [action: string];
}>();
defineSlots<{ status?: () => unknown }>();
const values = defineModel<Record<string, unknown>>({ required: true });
const focus = defineModel<string>('focus', { required: true });
const hover = defineModel<string>('hover', { required: true });
const folded = defineModel<boolean>('folded', { default: false });

const body = ref<HTMLElement>();
const head = ref<HTMLElement>();
const headH = useHeight(head);
const detent = ref<Detent>(0);
watch(folded, (f) => {
  if (f && !props.floating) detent.value = 0;
});
watch(detent, (d) => {
  if (d > 0) folded.value = false;
});
const parts = computed(() => headParts(props.floating, folded.value));
const heading = computed(() => t('workflow.tile.values'));
const foldStyle = computed(() => ({ '--head-h': `${headH.value}px` }));
const label = (o: WorkflowOptionDto) => props.node?.labels?.get(o.key) ?? nameOf(o);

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
      <BError :text="error" />
      <Transition name="v-fold" mode="out-in">
        <div v-if="node" :key="node.id" class="overview">
          <NodeFields v-model="values" :options="node.options" :label-of="label" />
          <NodeActions v-if="node.actions.length" :actions="node.actions" :busy="acting" :error="actError" @press="emit('act', $event)" />
          <ComfyEdit v-if="editor && node.special.length" :editor="editor" :path="path ?? ''" special />
        </div>
        <div v-else class="overview">
          <WorkflowValues v-model="values" v-model:focus="focus" v-model:hover="hover" :sections="sections" :titles="titles" :descs="descs" />
          <BDisclosure v-if="notes.length" :title="t('workflow.tile.notes')" :count="notes.length"><WorkflowGuide :notes="notes" /></BDisclosure>
          <ComfyEdit v-if="editor" :editor="editor" :path="path ?? ''" />
          <BDisclosure v-if="skipped.length" class="skipped" :title="t('workflow.skipped.title', { count: skipped.length })">
            <ul class="b-meta skipped-list"><li v-for="s in skipped" :key="s">{{ s }}</li></ul>
          </BDisclosure>
        </div>
      </Transition>
    </div>
  </BDetentSheet>
</template>
<style scoped>
/* 시트에선 손잡이가 제목이라 스크린 리더용으로만 남김 */
.docked .overview.title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.head{flex:none;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:6px var(--pad-tile) 12px;border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
:not(.docked)>.head{padding:4px var(--pad-tile) 12px}
:not(.docked)>.head>.fold-btn{margin-right:calc(4px - var(--pad-tile))}
.title{display:flex;align-items:center;gap:6px;min-height:44px;margin:0;min-width:0}
.overview.title{font-size:var(--fs-title);font-weight:700;letter-spacing:-.01em}
.up{transform:rotate(-90deg)}
.down{transform:rotate(90deg)}
.head>.title{grid-column:1}
.fold.float>.head{padding-bottom:4px;border-bottom:0}
.fold-btn{grid-column:2;grid-row:1;align-self:center}
.status{grid-column:1/-1}
.go{grid-column:1/-1;display:flex;gap:10px}
/* auto 높이 보간(미지원 브라우저는 즉시 전환) */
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
