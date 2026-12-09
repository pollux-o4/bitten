<script setup lang="ts">
import type { OfficialState } from '@bitten/contracts';
import { BBentoGrid, BIcon, BMeter, BPressButton, BTile, BToggle, t } from '@bitten/ui';
import { computed } from 'vue';
import { bytes } from '../lib/format';
import { isActionable, progressOf, useOfficialTemplates } from '../lib/officialTemplates';
import { useBitten } from '../lib/store';

/**
 * WF-002 공식 템플릿(그리기만): 데이터·받기·진행은 useOfficialTemplates가 원본.
 * 자리: 내 워크플로 목록 아래. 매일 여는 것은 내 워크플로이고, 템플릿은 가끔 받아 오는 출처라서
 * ComfyUI 사이드바(내 워크플로)와 템플릿 창이 나뉜 것과 같은 순서를 따른다.
 * 줄 전체가 스위치의 라벨이라 제목을 눌러도 고를 수 있다(엄지 목표가 넓다).
 */
const { state, loadLibrary } = useBitten();
const engineId = computed(() => state.health?.engines[0]?.id ?? '');
const o = useOfficialTemplates(engineId, loadLibrary);

/** 상태 → 문구 열쇠·색 단서. 표 하나라 상태가 늘면 여기만 고친다. */
const STATE: Record<OfficialState, { key: `official.state.${OfficialState}`; tone: 'tint' | 'warn' | 'muted' }> = {
  new: { key: 'official.state.new', tone: 'tint' },
  update: { key: 'official.state.update', tone: 'tint' },
  deleted: { key: 'official.state.deleted', tone: 'muted' },
  modified: { key: 'official.state.modified', tone: 'warn' },
  current: { key: 'official.state.current', tone: 'muted' },
};
</script>

<template>
  <BBentoGrid v-if="engineId" class="official">
    <BTile :span="4" class="tile">
      <header class="head">
        <h2>{{ t('official.section.title') }}</h2>
        <span v-if="o.actionable.value" class="badge">{{ t('official.notice.updates', { count: o.actionable.value }) }}</span>
        <span class="grow" />
        <BPressButton variant="primary" :disabled="!o.selected.value.size" :loading="o.busy.value" @click="o.sync">
          <BIcon name="download" :size="16" />{{ o.busy.value ? t('official.status.syncing') : t('official.sync.action') }}
        </BPressButton>
      </header>

      <p v-if="o.error.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.error.value }}</p>
      <p v-else-if="o.loaded.value && !o.items.value.length" class="b-meta">{{ t('official.list.empty') }}</p>

      <ul v-if="o.items.value.length" class="items">
        <li v-for="item in o.items.value" :key="item.path" class="item" :class="{ on: o.selected.value.has(item.path) }">
          <label class="row">
            <BToggle :model-value="o.selected.value.has(item.path)" :label="item.title"
              :disabled="o.busy.value || item.state === 'current'" @update:model-value="o.toggle(item.path)" />
            <span class="title">{{ item.title }}</span>
            <span class="state" :data-tone="STATE[item.state].tone" :data-strong="isActionable(item.state) || undefined">{{ t(STATE[item.state].key) }}</span>
          </label>
          <ul v-if="item.models.length" class="models">
            <li v-for="m in item.models" :key="`${m.directory}/${m.name}`" class="model">
              <span class="m-name" :title="m.name">{{ m.name }}</span>
              <span class="m-meta">{{ [m.size === undefined ? '' : bytes(m.size), m.license ?? t('official.model.licenseUnknown')].filter(Boolean).join(' · ') }}</span>
              <span v-if="m.present" class="m-ok"><BIcon name="check" :size="14" />{{ t('official.model.present') }}</span>
              <BMeter v-else-if="o.downloadOf(m)?.status === 'running'" class="m-meter" :progress="progressOf(o.downloadOf(m)!)" :label="t('official.model.downloading')" />
              <BPressButton v-else-if="m.url && m.directory" variant="secondary" @click="o.download(m)">
                {{ o.downloadOf(m)?.status === 'failed' ? t('official.model.retry') : t('official.model.download') }}
              </BPressButton>
            </li>
          </ul>
        </li>
      </ul>
      <p v-if="o.modelError.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.modelError.value }}</p>
    </BTile>
  </BBentoGrid>
</template>

<style scoped>
.official{margin-top:var(--gap-tile)}
.tile{display:grid;gap:12px}
.head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px}
.head h2{margin:0;font-size:var(--fs-title);font-weight:700;letter-spacing:var(--track-tight)}
.grow{flex:1}
.badge{padding:3px 10px;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);font-size:var(--fs-caption);font-weight:600;font-variant-numeric:tabular-nums}
.b-err,.b-meta{margin:0;display:flex;align-items:center;gap:6px}
.items{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.item{border-radius:var(--r-control);transition:background-color var(--dur-fast) ease}
.item.on{background:color-mix(in srgb,var(--tint) 9%,transparent)}
.row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:6px 10px;padding:2px 12px 2px 0;cursor:pointer}
.title{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.state{font-size:var(--fs-caption);color:var(--ink-muted);white-space:nowrap}
.state[data-strong]{color:var(--tint-ink);font-weight:600}
.state[data-tone=warn]{color:var(--warning)}
/* 모델 줄: 스위치 너비만큼 들여 제목 아래에 붙는다. 이름은 길어도 한 줄(줄임표 + 툴팁). */
.models{list-style:none;margin:0;padding:0 12px 10px calc(var(--touch) + 10px);display:grid;gap:6px}
.model{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 12px;font-size:var(--fs-footnote)}
.m-name{font-family:var(--font-mono);font-size:var(--fs-caption);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-meta{grid-column:1;color:var(--ink-muted);font-size:var(--fs-caption)}
.model>:nth-child(3){grid-column:2;grid-row:1/span 2}
.m-ok{display:inline-flex;align-items:center;gap:4px;color:var(--success);font-weight:600}
.m-meter{min-width:120px}
@media (max-width:600px){.models{padding-left:12px}}
</style>
