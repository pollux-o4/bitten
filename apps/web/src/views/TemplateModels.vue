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
  ready: (m) => m.found,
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
        <span class="mark" aria-hidden="true"><BIcon v-if="status === 'ready' || status === 'linked'" name="check" :size="11" /><BIcon v-else-if="status === 'broken'" name="alert" :size="12" /></span>
        <span class="text">
          <span class="name" :title="m.name">{{ m.name }}</span>
          <span class="note" :title="m.linked ?? m.found"><b>{{ t(BADGE[status]) }}</b><template v-if="NOTE[status](m)"> · {{ NOTE[status](m) }}</template></span>
        </span>
        <BMeter v-if="dl?.status === 'running'" class="meter" :progress="progressOf(dl)" :label="t('official.model.downloading')" />
        <span v-else-if="status !== 'ready'" class="acts">
          <BPressButton v-if="m.directory" variant="plain" class="link" @click="emit('link', m)">
            {{ status === 'linked' ? t('official.model.relink') : t('official.model.link') }}
          </BPressButton>
          <BPressButton v-if="status !== 'linked' && m.url && m.directory" variant="plain" class="get" @click="o.download(m)">
            {{ dl?.status === 'failed' ? t('official.model.retry') : t('official.model.download') }}
          </BPressButton>
        </span>
      </li>
    </ul>
  </section>
</template>
<style scoped>
/* iOS 묶은 목록(inset grouped): 머리말은 작은 대문자 톤, 줄은 한 장의 둥근 판 안에서 머리카락 선으로만 나눈다. */
.models{margin-top:22px}
.label{display:flex;justify-content:space-between;align-items:baseline;margin:0 4px 7px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.count{font-weight:500;font-variant-numeric:tabular-nums;transition:color var(--dur-fast) ease}
.count.done{color:var(--success)}
ul{list-style:none;margin:0;padding:0;display:grid;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 4.5%,transparent);overflow:hidden}
.row{position:relative;display:flex;align-items:center;gap:12px;min-height:56px;padding:9px 8px 9px 14px}
/* 나눔선은 글자 시작점부터(아이콘 밑은 비움), 0.5px. */
.row+.row::before{content:'';position:absolute;top:0;left:46px;right:0;border-top:.5px solid color-mix(in srgb,var(--ink) 12%,transparent)}
/* 상태 표시: 채운 원(준비) · 점선 원(빠짐) · 경고색 원(끊김). 아래 줄 글자가 같은 말을 해서 색만으로 구분하지 않는다. */
.mark{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;color:var(--on-tint);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 22%,transparent)}
[data-status='missing'] .mark{box-shadow:none;border:1.5px dashed color-mix(in srgb,var(--ink) 30%,transparent);box-sizing:border-box}
[data-status='ready'] .mark,[data-status='linked'] .mark{background:var(--success);box-shadow:none}
[data-status='broken'] .mark{background:var(--warning);box-shadow:none}
.text{flex:1;min-width:0;display:grid;gap:2px}
/* 모델 파일명은 끝(정밀도·형식)이 중요해서 자르지 않고 두 줄까지 접는다. */
.name{font-size:var(--fs-body);font-weight:500;letter-spacing:-.01em;line-height:1.3;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.note{font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.note b{font-weight:500}
[data-status='linked'] .note b{color:var(--success)}
[data-status='broken'] .note,[data-status='broken'] .note b{color:var(--warning)}
.acts{flex:none;display:flex;align-items:center}
.link,.get{min-height:36px;padding:0 8px;font-size:var(--fs-footnote)}
.link{color:var(--ink-muted);font-weight:500}
/* 받기: 강조색 옅은 알약(App Store '받기' 문법). */
.acts .get{min-width:56px;margin-left:2px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--tint) 13%,transparent);color:var(--tint-ink);font-weight:700}
.acts .get:active:not(:disabled){background:color-mix(in srgb,var(--tint) 22%,transparent)}
.meter{width:96px;margin-right:6px}
</style>
