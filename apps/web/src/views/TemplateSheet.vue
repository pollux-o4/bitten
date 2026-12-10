<script setup lang="ts">
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { BIcon, BMediaTile, BMeter, BPressButton, BSegmented, t, useModal } from '@bitten/ui';
import { computed, ref } from 'vue';
import { bytes } from '../lib/format';
import {
  isReceived,
  localized,
  missingOf,
  progressOf,
  type TemplateLang,
  type useOfficialTemplates,
} from '../lib/officialTemplates';

/**
 * WF-002 템플릿 한 개의 자세히(App Store 상세처럼 아래에서 올라오는 시트, 넓은 화면에서는 가운데).
 * 위에서 아래로: 그림 → 이름·분류 → 설명 → 빠진 모델(파일마다 받기) → 할 일 하나(받기·업데이트·열기, 엄지 자리).
 */
const props = defineProps<{
  item: OfficialWorkflowDto;
  thumb?: string | undefined;
  official: ReturnType<typeof useOfficialTemplates>;
}>();
const emit = defineEmits<{ close: []; open: [] }>();
const o = props.official;
const root = ref<HTMLElement>();
useModal(root, { close: () => emit('close') });

/** 설명 언어: 한 번 고르면 다른 템플릿을 열어도 유지한다(이 기기에 기억). */
const LANG_KEY = 'bitten.templateLang';
const lang = ref<TemplateLang>(localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ko');
const setLang = (v: TemplateLang) => {
  lang.value = v;
  localStorage.setItem(LANG_KEY, v);
};
const hasKo = computed(() => Boolean(props.item.ko?.title || props.item.ko?.description));
const langs = [
  { value: 'ko' as const, label: 'KR' },
  { value: 'en' as const, label: 'ENG' },
];
const text = computed(() => localized(props.item, hasKo.value ? lang.value : 'en'));
const missing = computed(() => missingOf(props.item));
const opens = computed(() => props.item.state === 'current');
const action = computed(() =>
  props.item.state === 'update'
    ? t('official.item.update')
    : opens.value
      ? t('official.sheet.open')
      : t('official.item.get'),
);
const meta = computed(() =>
  [
    text.value.group,
    props.item.api ? t('official.card.apiFact') : undefined,
    isReceived(props.item.state) ? t('official.card.received') : undefined,
  ]
    .filter(Boolean)
    .join(' · '),
);
function act() {
  if (opens.value) emit('open');
  else void o.get([props.item.path]);
}
</script>
<template>
  <div class="scrim" @click.self="emit('close')">
    <section ref="root" class="sheet" role="dialog" aria-modal="true" :aria-label="text.title">
      <div class="grab" aria-hidden="true" />
      <BPressButton shape="round" class="close" :label="t('official.sheet.close')" @click="emit('close')"><BIcon name="close" :size="18" /></BPressButton>
      <div class="body b-scroll-y">
        <BMediaTile class="art" :span="1" :ratio="4 / 3" :src="thumb" :alt="text.title" />
        <div class="title-row">
          <h2 class="name">{{ text.title }}</h2>
          <BSegmented v-if="hasKo" class="lang" :model-value="lang" :label="t('official.sheet.lang')" :options="langs" @update:model-value="setLang" />
        </div>
        <p v-if="meta" class="meta">{{ meta }}</p>
        <p v-if="text.description" class="desc" :lang="hasKo ? lang : 'en'">{{ text.description }}</p>

        <p v-if="o.modelError.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.modelError.value }}</p>
        <section v-if="missing.models.length" class="models">
          <h3 class="label">{{ t('official.sheet.models') }}<span v-if="missing.bytes !== undefined" class="sum">{{ bytes(missing.bytes) }}</span></h3>
          <ul>
            <li v-for="m in missing.models" :key="`${m.directory}/${m.name}`" class="model">
              <span class="m-text">
                <span class="m-name" :title="m.name">{{ m.name }}</span>
                <span v-if="m.size !== undefined" class="m-size">{{ bytes(m.size) }}</span>
              </span>
              <BMeter v-if="o.downloadOf(m)?.status === 'running'" class="m-meter" :progress="progressOf(o.downloadOf(m)!)" :label="t('official.model.downloading')" />
              <BPressButton v-else-if="m.url && m.directory" variant="secondary" @click="o.download(m)">
                {{ o.downloadOf(m)?.status === 'failed' ? t('official.model.retry') : t('official.model.download') }}
              </BPressButton>
            </li>
          </ul>
        </section>
      </div>
      <p v-if="o.error.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.error.value }}</p>
      <BPressButton :variant="opens ? 'secondary' : 'primary'" class="act" :loading="o.isGetting([item.path])" @click="act">{{ action }}</BPressButton>
    </section>
  </div>
</template>
<style scoped>
/* 바탕은 흐려지고(200ms), 시트는 제 키만큼 아래에서 올라온다(iOS 서랍 곡선). 닫힘은 즉시: 손을 떼면 끝. */
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;justify-content:center;background:var(--scrim);transition:opacity var(--dur-fade) ease}
.sheet{position:relative;width:100%;max-width:560px;max-height:min(88dvh,860px);display:flex;flex-direction:column;gap:12px;padding:8px 16px calc(16px + env(safe-area-inset-bottom));border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas);transition:transform var(--dur-slow) cubic-bezier(.32,.72,0,1)}
@starting-style{.scrim{opacity:0}.sheet{transform:translateY(100%)}}
.grab{width:36px;height:5px;border-radius:var(--r-pill);background:var(--ink-muted);opacity:.4;margin:0 auto}
.close{position:absolute;top:28px;right:28px;z-index:2}
.body{display:grid;gap:8px;min-height:0;padding-top:4px}
.art{border-radius:calc(var(--r-tile) * .7)}
.title-row{display:flex;align-items:flex-start;gap:12px;margin-top:8px}
.title-row .name{flex:1;min-width:0}
.lang{flex:none;width:120px}
.name{margin:0;font-size:var(--fs-title);line-height:1.3}
.meta{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.desc{margin:4px 0 0;font-size:var(--fs-body);line-height:1.5;color:var(--ink)}
.models{margin-top:8px}
.label{display:flex;justify-content:space-between;margin:0 0 6px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.sum{font-variant-numeric:tabular-nums;font-weight:500}
.models ul{list-style:none;margin:0;padding:0;display:grid}
.model{display:flex;align-items:center;gap:10px;min-height:var(--touch);padding:6px 0}
.model+.model{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.m-text{flex:1;min-width:0;display:grid}
.m-name{font-size:var(--fs-footnote);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-size{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.m-meter{width:110px}
.b-err{display:flex;align-items:center;gap:6px;margin:0}
.act{width:100%}
/* 넓은 화면: 가운데 카드(모서리 모두 둥글게, 아래가 아닌 살짝 아래에서 떠오른다). */
@media (min-width:720px){
  .scrim{align-items:center;padding:24px}
  .sheet{border-radius:var(--r-sheet);padding-bottom:16px}
  .grab{display:none}
  @starting-style{.sheet{transform:translateY(24px) scale(.97)}}
}
</style>
