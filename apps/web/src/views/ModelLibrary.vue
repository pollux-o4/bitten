<script setup lang="ts">
import type { EngineConfigDto, StorageDto } from '@bitten/contracts';
import { BDisclosure, BMeter, BPressButton, BSearch, BTile } from '@bitten/ui';
import { computed, ref } from 'vue';
import { bytes } from '../lib/format';
import { filterGroups, groupModels, shortPath } from '../lib/modelLibrary';

/** HOST-003: 엔진이 가진 모델 파일, 종류별 묶음. 요약 타일 + 종류마다 접힌 목록(펼친 종류만 기억). */
const props = defineProps<{
  storage: StorageDto | null;
  failed: boolean;
  engines: readonly EngineConfigDto[];
}>();

const engineLabels = computed(() => Object.fromEntries(props.engines.map((e) => [e.id, e.label])));
const allGroups = computed(() => groupModels(props.storage?.models ?? [], engineLabels.value));
/** 워크플로 목록과 같은 규칙: 많을 때만 검색 칸, 검색 중에는 맞는 종류를 모두 펼친다. */
const SEARCH_FROM = 8;
const query = ref('');
const searching = computed(() => !!query.value.trim());
const groups = computed(() => filterGroups(allGroups.value, query.value));
const isOpen = (kind: string) => searching.value || openKinds.value.has(kind);
const total = computed(() => allGroups.value.reduce((sum, g) => sum + g.bytes, 0));
const count = computed(() => props.storage?.models.length ?? 0);
const sizeUnknown = computed(() => allGroups.value.every((g) => g.unknown === g.rows.length));
const unreadable = computed(() => (props.storage?.unreadable ?? []).map((id) => engineLabels.value[id] ?? id));

/** 모델이 실제로 놓인 폴더, 전체 대비 비중. 경로는 끝 두 조각만 보이고 전체는 title로. */
const roots = computed(() => {
  const list = props.storage?.roots ?? [];
  const sum = list.reduce((acc, r) => acc + r.bytes, 0) || 1;
  return list.map((r) => ({ ...r, short: shortPath(r.path), share: r.bytes / sum }));
});

const openKinds = ref(new Set<string>());
function toggleKind(kind: string) {
  const next = new Set(openKinds.value);
  if (!next.delete(kind)) next.add(kind);
  openKinds.value = next;
}
/** 파일이 많은 종류(LoRA 수백 개)는 처음 이만큼만 보이고(찾기는 검색이 맡는다) '더 보기'로 늘린다. */
const ROWS_STEP = 10;
const MORE_STEP = ROWS_STEP * 3;
const shown = ref<Record<string, number>>({});
const rowsOf = (kind: string) => shown.value[kind] ?? ROWS_STEP;
const showMore = (kind: string) => {
  shown.value = { ...shown.value, [kind]: rowsOf(kind) + MORE_STEP };
};
</script>
<template>
  <BTile :span="4" label="모델" class="lib">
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

      <section v-if="roots.length" class="block" aria-label="모델 위치">
        <h3 class="block-title">위치</h3>
        <ul class="roots">
          <li v-for="r in roots" :key="r.path" class="root">
            <div class="root-line">
              <span class="root-path" :title="r.path">{{ r.short }}</span>
              <span class="size">{{ r.files }}개 · {{ bytes(r.bytes) }}</span>
            </div>
            <BMeter :progress="r.share" :label="`${r.path} 모델 비중`" />
          </li>
        </ul>
      </section>

      <section v-if="allGroups.length" class="block" aria-label="모델 종류">
        <h3 class="block-title">종류</h3>
        <BSearch
          v-if="count > SEARCH_FROM"
          v-model="query"
          label="모델 검색"
          placeholder="이름·폴더·종류로 찾기"
          class="search"
        />
        <p v-if="searching && !groups.length" class="note" role="status">'{{ query.trim() }}' 검색 결과가 없어요.</p>
        <BDisclosure
          v-for="g in groups"
          :key="g.kind"
          :title="g.unknown === g.rows.length ? g.label : `${g.label} · ${bytes(g.bytes)}`"
          :count="g.rows.length"
          :open="isOpen(g.kind)"
          @update:open="!searching && toggleKind(g.kind)"
        >
          <ul class="files">
            <li v-for="m in g.rows.slice(0, rowsOf(g.kind))" :key="m.key" class="model">
              <span class="model-text">
                <span class="model-name" :title="m.dir ? `${m.dir}/${m.base}` : m.base">{{ m.base }}</span>
                <span v-if="m.dir || m.only" class="model-meta">{{ [m.dir, m.only].filter(Boolean).join(' · ') }}</span>
              </span>
              <span class="size">{{ m.bytes === undefined ? '—' : bytes(m.bytes) }}</span>
            </li>
          </ul>
          <div v-if="g.rows.length > rowsOf(g.kind)">
            <BPressButton variant="secondary" type="button" @click="showMore(g.kind)">
              {{ Math.min(MORE_STEP, g.rows.length - rowsOf(g.kind)) }}개 더 보기
            </BPressButton>
          </div>
        </BDisclosure>
      </section>
    </template>
  </BTile>
</template>
<style scoped>
.note{margin:10px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
.model-sum{margin:8px 0 0;font-size:var(--fs-body);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.model-sum b{font-size:var(--fs-title);color:var(--ink);margin-right:4px}
.block{margin-top:16px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.block-title{margin:0 0 8px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.search{margin-bottom:8px}
.roots{list-style:none;margin:0;padding:0;display:grid;gap:12px}
.root{display:grid;gap:6px}
.root-line{display:flex;align-items:baseline;gap:12px}
.root-path{flex:1;min-width:0;font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.files{list-style:none;margin:0;padding:0}
.model{position:relative;display:flex;align-items:center;gap:12px;min-height:var(--touch);padding:6px 0}
.model+.model{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.model-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.model-name{font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-meta{font-size:var(--fs-footnote);color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap;font-size:var(--fs-footnote)}
</style>
