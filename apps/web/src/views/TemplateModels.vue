<script setup lang="ts">
import { BIcon, BMeter, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { bytes } from '../lib/format';
import {
  type ModelStatus,
  modelKey,
  type OfficialModel,
  progressOf,
  statusOf,
  type useOfficialTemplates,
} from '../lib/officialTemplates';

/**
 * WF-002 템플릿에 필요한 모델 전부와 각자의 상태. 빠진 모델은 두 길: 받기 · 내 파일 연결(이미 직접 받아 둔 사람).
 * 준비된 줄은 조용히(체크 하나), 할 일이 남은 줄만 버튼을 보인다.
 */
const props = defineProps<{ models: readonly OfficialModel[]; official: ReturnType<typeof useOfficialTemplates> }>();
const emit = defineEmits<{ link: [model: OfficialModel] }>();
const o = props.official;

const rows = computed(() => props.models.map((m) => ({ m, status: statusOf(m), dl: o.downloadOf(m) })));
const ready = computed(() => rows.value.filter((r) => r.status === 'ready' || r.status === 'linked').length);

/** 상태 배지(색 + 글자)와 보조 줄. 색만으로 구분하지 않게 배지에 글자를 함께 둔다. */
const BADGE = {
  ready: 'official.model.ready',
  linked: 'official.model.mine',
  broken: 'official.model.gone',
  missing: 'official.model.missing',
} as const satisfies Record<ModelStatus, string>;
const NOTE: Record<ModelStatus, (m: OfficialModel) => string | undefined> = {
  ready: () => undefined,
  linked: (m) => m.linked,
  broken: () => t('official.model.goneHint'),
  missing: (m) => (m.size !== undefined ? bytes(m.size) : undefined),
};
</script>
<template>
  <section class="models" :aria-label="t('official.sheet.models')">
    <h3 class="label">
      {{ t('official.sheet.models') }}
      <span class="count" :class="{ done: ready === rows.length }">{{ t('official.sheet.ready', { ready, total: rows.length }) }}</span>
    </h3>
    <ul>
      <li v-for="{ m, status, dl } in rows" :key="modelKey(m)" class="row" :data-status="status">
        <span class="text">
          <span class="name" :title="m.name">{{ m.name }}</span>
          <span class="meta">
            <span class="badge"><BIcon v-if="status === 'ready' || status === 'linked'" name="check" :size="12" />{{ t(BADGE[status]) }}</span>
            <span v-if="NOTE[status](m)" class="note" :title="m.linked">{{ NOTE[status](m) }}</span>
          </span>
        </span>
        <BMeter v-if="dl?.status === 'running'" class="meter" :progress="progressOf(dl)" :label="t('official.model.downloading')" />
        <span v-else-if="status !== 'ready'" class="acts">
          <BPressButton v-if="m.directory" variant="plain" class="link" @click="emit('link', m)">
            {{ status === 'linked' ? t('official.model.relink') : t('official.model.link') }}
          </BPressButton>
          <BPressButton v-if="status !== 'linked' && m.url && m.directory" variant="secondary" @click="o.download(m)">
            {{ dl?.status === 'failed' ? t('official.model.retry') : t('official.model.download') }}
          </BPressButton>
        </span>
      </li>
    </ul>
  </section>
</template>
<style scoped>
.models{margin-top:8px}
.label{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 6px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.count{font-weight:500;font-variant-numeric:tabular-nums;transition:color var(--dur-fast) ease}
.count.done{color:var(--success)}
/* 묶인 목록: 우물 배경 한 장 안에 줄을 나눠 '한 덩어리 체크리스트'로 읽히게. */
ul{list-style:none;margin:0;padding:0 12px;display:grid;background:color-mix(in srgb,var(--ink) 4%,transparent);border:1px solid color-mix(in srgb,var(--ink) 8%,transparent);border-radius:var(--r-control)}
.row{display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:8px 0}
.row+.row{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.text{flex:1;min-width:0;display:grid;gap:3px}
.name{font-size:var(--fs-footnote);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.meta{display:flex;align-items:center;gap:6px;min-width:0}
/* 상태 배지: 알약 하나에 색과 글자. 준비됨·내 파일=초록, 끊김=경고, 없음=중립. */
.badge{--c:var(--ink-muted);flex:none;display:inline-flex;align-items:center;gap:3px;padding:1px 8px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:600;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent)}
[data-status='ready'] .badge,[data-status='linked'] .badge{--c:var(--success)}
[data-status='broken'] .badge{--c:var(--warning)}
.note{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-status='ready'] .name{color:var(--ink-muted)}
.acts{flex:none;display:flex;align-items:center;gap:4px}
.link{padding:0 10px;font-size:var(--fs-footnote);color:var(--tint-ink)}
.meter{width:110px}
</style>
