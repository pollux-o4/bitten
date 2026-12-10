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

const NOTE: Record<ModelStatus, (m: OfficialModel) => string | undefined> = {
  ready: () => t('official.model.ready'),
  linked: (m) => t('official.model.linked', { file: m.linked ?? '' }),
  broken: (m) => t('official.model.broken', { file: m.linked ?? '' }),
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
        <span class="mark" aria-hidden="true"><BIcon v-if="status === 'ready' || status === 'linked'" name="check" :size="14" /></span>
        <span class="text">
          <span class="name" :title="m.name">{{ m.name }}</span>
          <span v-if="NOTE[status](m)" class="note" :title="m.linked">{{ NOTE[status](m) }}</span>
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
.label{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 4px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.count{font-weight:500;font-variant-numeric:tabular-nums;transition:color var(--dur-fast) ease}
.count.done{color:var(--success)}
ul{list-style:none;margin:0;padding:0;display:grid}
.row{display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:6px 0}
.row+.row{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
/* 상태 표시: 준비됨은 초록 체크, 빠짐은 빈 고리, 끊긴 연결은 경고색 고리. 색만으로 구분하지 않게 보조 줄 글이 함께 간다. */
.mark{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--ink) 25%,transparent);color:var(--on-tint)}
[data-status='ready'] .mark,[data-status='linked'] .mark{border-color:var(--success);background:var(--success)}
[data-status='broken'] .mark{border-color:var(--warning)}
.text{flex:1;min-width:0;display:grid}
.name{font-size:var(--fs-footnote);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.note{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-status='broken'] .note{color:var(--warning)}
[data-status='ready'] .name{color:var(--ink-muted)}
.acts{flex:none;display:flex;align-items:center;gap:4px}
/* 글자 버튼: 받기보다 한 단계 낮은 길(BPressButton plain에 강조색만). */
.link{padding:0 10px;font-size:var(--fs-footnote);color:var(--tint-ink)}
.meter{width:110px}
</style>
