<script setup lang="ts">
import type { EngineConfigDto, StorageDto } from '@bitten/contracts';
import { BListGroup, BPressButton, BTile } from '@bitten/ui';
import { computed, ref } from 'vue';
import { bytes } from '../lib/format';
import { groupModels } from '../lib/modelLibrary';

/** HOST-003: 엔진이 가진 모델 파일, 종류별 묶음. 요약 타일 + 종류마다 접힌 목록(펼친 종류만 기억). */
const props = defineProps<{
  storage: StorageDto | null;
  failed: boolean;
  engines: readonly EngineConfigDto[];
}>();

const engineLabels = computed(() => Object.fromEntries(props.engines.map((e) => [e.id, e.label])));
const groups = computed(() => groupModels(props.storage?.models ?? [], engineLabels.value));
const total = computed(() => groups.value.reduce((sum, g) => sum + g.bytes, 0));
const count = computed(() => props.storage?.models.length ?? 0);
const sizeUnknown = computed(() => groups.value.every((g) => g.unknown === g.rows.length));
const unreadable = computed(() => (props.storage?.unreadable ?? []).map((id) => engineLabels.value[id] ?? id));

const openKinds = ref(new Set<string>());
function toggleKind(kind: string) {
  const next = new Set(openKinds.value);
  if (!next.delete(kind)) next.add(kind);
  openKinds.value = next;
}
/** 파일이 많은 종류(LoRA 수백 개)는 처음 이만큼만 보이고 '더 보기'로 늘린다. */
const ROWS_STEP = 30;
const MORE_STEP = ROWS_STEP * 4;
const shown = ref<Record<string, number>>({});
const rowsOf = (kind: string) => shown.value[kind] ?? ROWS_STEP;
const showMore = (kind: string) => {
  shown.value = { ...shown.value, [kind]: rowsOf(kind) + MORE_STEP };
};
</script>
<template>
  <BTile :span="4" label="모델">
    <p v-if="failed" class="note danger" role="alert">모델 목록을 불러오지 못했어요.</p>
    <p v-else-if="!storage" class="note" role="status">모델을 세고 있어요…</p>
    <template v-else>
      <p v-if="count" class="model-sum">
        <b>{{ count }}개</b>
        <span v-if="!sizeUnknown">· {{ bytes(total) }}</span>
      </p>
      <p v-else-if="!unreadable.length" class="note">ComfyUI 모델 폴더가 비어 있어요.</p>
      <p v-if="count && sizeUnknown" class="note">ComfyUI가 다른 기기에 있어 파일 크기는 보이지 않아요.</p>
      <p v-if="unreadable.length" class="note danger" role="alert">
        {{ unreadable.join(' · ') }}에서 모델 목록을 받지 못했어요.
      </p>
      <p v-if="storage.truncated" class="note">모델이 너무 많아 일부만 보여요.</p>
    </template>
  </BTile>
  <BListGroup
    v-for="g in groups"
    :key="g.kind"
    class="span"
    :title="g.unknown === g.rows.length ? g.label : `${g.label} · ${bytes(g.bytes)}`"
    :count="g.rows.length"
    collapsible
    :open="openKinds.has(g.kind)"
    @update:open="toggleKind(g.kind)"
  >
    <li v-for="m in g.rows.slice(0, rowsOf(g.kind))" :key="m.key" class="model">
      <span class="model-text">
        <span class="model-name" :title="m.dir ? `${m.dir}/${m.base}` : m.base">{{ m.base }}</span>
        <span v-if="m.dir || m.only" class="model-meta">{{ [m.dir, m.only].filter(Boolean).join(' · ') }}</span>
      </span>
      <span class="size">{{ m.bytes === undefined ? '—' : bytes(m.bytes) }}</span>
    </li>
    <li v-if="g.rows.length > rowsOf(g.kind)" class="more">
      <BPressButton variant="secondary" type="button" @click="showMore(g.kind)">
        {{ Math.min(MORE_STEP, g.rows.length - rowsOf(g.kind)) }}개 더 보기
      </BPressButton>
    </li>
  </BListGroup>
</template>
<style scoped>
.note{margin:10px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
.span{grid-column:1/-1}
.model-sum{margin:8px 0 0;font-size:var(--fs-body);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.model-sum b{font-size:var(--fs-title);color:var(--ink);margin-right:4px}
.model{position:relative;display:flex;align-items:center;gap:12px;min-height:var(--touch);padding:8px var(--pad-tile)}
.model+.model::before{content:'';position:absolute;top:0;right:0;left:var(--pad-tile);border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.model-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.model-name{font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-meta{font-size:var(--fs-footnote);color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.more{padding:8px var(--pad-tile) 4px}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap}
</style>
