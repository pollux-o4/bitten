<script setup lang="ts">
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { BIcon, BMediaTile, BPressButton, BSegmented, t, useModal } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { bytes } from '../lib/format';
import {
  knownBytes,
  localized,
  modelKey,
  sheetPlan,
  type TemplateAct,
  type TemplateLang,
  type useOfficialTemplates,
} from '../lib/officialTemplates';
import ModelLinkPicker from './ModelLinkPicker.vue';
import TemplateModels from './TemplateModels.vue';

/**
 * WF-002 템플릿 한 개의 자세히(좁은 화면은 아래에서 올라오는 시트, 넓은 화면은 가운데 카드).
 * 위에서 아래로: 그림 → 이름·분류 → 설명 → 필요한 모델(받기 · 내 파일 연결) → 버튼(엄지 자리).
 * 모델이 빠졌으면 '모델 받기'가 주 버튼, 템플릿 버튼은 보조로 남아 직접 준비하는 사람도 막지 않는다.
 * 내 파일 연결은 같은 시트 안의 다음 단계로 밀려 들어온다(시트를 겹쳐 열지 않는다).
 */
const props = defineProps<{
  item: OfficialWorkflowDto;
  thumb?: string | undefined;
  official: ReturnType<typeof useOfficialTemplates>;
}>();
const emit = defineEmits<{ close: []; open: [] }>();
const o = props.official;
const root = ref<HTMLElement>();
/** 연결 중인 모델의 열쇠(폴더/이름). 모델 자체는 목록에서 찾는다: 연결 직후 새 상태가 그대로 보인다(복사본 없음). */
const linkingKey = ref<string>();
const linkTarget = computed(() => {
  const m = props.item.models.find((x) => modelKey(x) === linkingKey.value);
  return m?.directory ? { ...m, directory: m.directory } : undefined;
});
const endLink = () => {
  linkingKey.value = undefined;
};
/** Esc·바깥: 연결 화면이면 상세로, 상세면 닫기. */
useModal(root, {
  close: () => {
    if (linkTarget.value) endLink();
    else emit('close');
  },
});
watch(() => props.item.path, endLink);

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
const plan = computed(() => sheetPlan(props.item));
const planBytes = computed(() => knownBytes(plan.value.models));
const ACT: Record<TemplateAct, string> = {
  get: t('official.sheet.openNow'),
  update: t('official.item.update'),
  open: t('official.sheet.open'),
  openAnyway: t('official.sheet.openAnyway'),
  getOnly: t('official.sheet.getOnly'),
};
/** 받은 상태는 버튼 이름(열기·업데이트)이 이미 말한다: 모델의 '받기'와 헷갈리는 '받음'은 싣지 않는다. */
const meta = computed(() =>
  [text.value.group, props.item.api ? t('official.card.apiFact') : undefined].filter(Boolean).join(' · '),
);
const opens = computed(() => plan.value.template === 'open' || plan.value.template === 'openAnyway');
const anyMissing = computed(() => props.item.models.some((m) => !m.present));
async function act() {
  if (opens.value) return emit('open');
  const autoOpen = plan.value.template === 'get';
  await o.get([props.item.path]);
  if (autoOpen && !o.error.value) emit('open');
}
</script>
<template>
  <div class="scrim" @click.self="emit('close')">
    <section ref="root" class="sheet" :class="{ linking: linkTarget }" role="dialog" aria-modal="true" :aria-label="text.title">
      <div class="grab" aria-hidden="true" />
      <BPressButton v-if="!linkTarget" variant="media" shape="round" class="close" :label="t('official.sheet.close')" @click="emit('close')"><BIcon name="close" :size="15" /></BPressButton>
      <div class="body b-scroll-y" :class="{ linking: linkTarget }">
        <ModelLinkPicker v-if="linkTarget" :key="linkTarget.name" :model="linkTarget" :official="o" @back="endLink" />
        <template v-else>
          <BMediaTile class="art" bleed :span="1" :ratio="4 / 3" :src="thumb" :alt="text.title" />
          <div class="title-row">
            <h2 class="name">{{ text.title }}</h2>
            <BSegmented v-if="hasKo" class="lang" :model-value="lang" :label="t('official.sheet.lang')" :options="langs" @update:model-value="setLang" />
          </div>
          <p v-if="meta" class="meta">{{ meta }}</p>
          <p v-if="text.description" class="desc" :lang="hasKo ? lang : 'en'">{{ text.description }}</p>

          <p v-if="o.modelError.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.modelError.value }}</p>
          <TemplateModels v-if="item.models.length" :models="item.models" :official="o" @link="(m) => (linkingKey = modelKey(m))" />
          <p v-if="anyMissing" class="hint">
            {{ t('official.sheet.hint') }}
            <BPressButton variant="plain" class="rescan" :loading="o.refreshing.value" @click="o.reload()">{{ t('official.sheet.rescan') }}</BPressButton>
          </p>
        </template>
      </div>
      <template v-if="!linkTarget">
        <p v-if="o.error.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.error.value }}</p>
        <div class="acts">
          <BPressButton v-if="plan.models.length" variant="primary" class="act" @click="o.downloadAll(plan.models)">
            {{ t('official.model.downloadAll', { count: plan.models.length }) }}<span v-if="planBytes !== undefined" class="act-size">{{ bytes(planBytes) }}</span>
          </BPressButton>
          <BPressButton :variant="plan.models.length ? 'plain' : 'primary'" class="act" :class="{ quiet: plan.models.length }" :loading="o.isGetting([item.path])" @click="act">{{ ACT[plan.template] }}</BPressButton>
        </div>
      </template>
    </section>
  </div>
</template>
<style scoped>
/* 바탕은 흐려지고, 시트는 제 키만큼 아래에서 올라온다(iOS 서랍 곡선). 그림은 시트 끝까지 꽉 채우고(가장자리 없음), 글은 그 아래 한 단에. */
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;justify-content:center;background:var(--scrim);transition:opacity var(--dur-fade) ease}
.sheet{position:relative;width:100%;max-width:520px;max-height:min(90dvh,880px);display:flex;flex-direction:column;overflow:hidden;border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas);box-shadow:0 -1px 0 color-mix(in srgb,var(--ink) 6%,transparent);transition:transform var(--dur-slow) cubic-bezier(.32,.72,0,1)}
@starting-style{.scrim{opacity:0}.sheet{transform:translateY(100%)}}
.grab{position:absolute;top:7px;left:50%;translate:-50% 0;z-index:3;width:36px;height:5px;border-radius:var(--r-pill);background:var(--on-tint);opacity:.6}
.close{position:absolute;top:6px;right:6px;z-index:3}
.body{display:flex;flex-direction:column;min-height:0;padding:0 20px 8px}
.body.linking{padding-top:20px}
/* 연결 단계는 키를 고정한다(큰 단계 시트): 폴더를 오가며 목록 길이가 바뀌어도 시트 가장자리가 움직이지 않게. */
.sheet.linking{height:min(90dvh,880px)}
.sheet.linking .body{flex:1}
/* 그림: 시트 위 모서리를 그대로 이어받아 꽉 채움. 아래쪽은 아주 옅은 안쪽 선으로만 끊는다. */
.art{margin:0 -20px}
.title-row{display:flex;align-items:center;gap:12px;margin-top:18px}
.title-row .name{flex:1;min-width:0}
.lang{flex:none;width:104px}
.name{margin:0;font-size:var(--fs-headline);font-weight:700;line-height:1.2;letter-spacing:-.022em;text-wrap:balance}
.meta{margin:4px 0 0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.desc{margin:12px 0 4px;font-size:var(--fs-body);line-height:1.5;color:color-mix(in srgb,var(--ink) 82%,transparent);text-wrap:pretty}
.hint{margin:10px 2px 0;font-size:var(--fs-caption);line-height:1.5;color:var(--ink-muted)}
.rescan{min-height:28px;padding:0 4px;font-size:var(--fs-caption);font-weight:600;color:var(--tint-ink)}
.b-err{display:flex;align-items:center;gap:6px;margin:8px 20px 0}
/* 버튼: 주 동작 하나만 꽉 찬 알약, 다른 길은 그 아래 글자 버튼(같은 무게로 경쟁하지 않게). */
.acts{display:grid;gap:2px;padding:12px 20px calc(14px + env(safe-area-inset-bottom));border-top:.5px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.act{width:100%;min-height:50px;font-size:var(--fs-title);letter-spacing:-.01em}
.act.quiet{min-height:40px;font-size:var(--fs-body);font-weight:600;color:var(--tint-ink)}
.act-size{margin-left:6px;font-weight:500;opacity:.75;font-variant-numeric:tabular-nums}
@media (min-width:720px){
  .scrim{align-items:center;padding:24px}
  .sheet{border-radius:var(--r-sheet)}
  .grab{display:none}
  .acts{padding-bottom:16px}
  @starting-style{.sheet{transform:translateY(16px) scale(.97)}}
}
</style>
