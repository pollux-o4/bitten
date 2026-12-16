<script setup lang="ts">
import type { OfficialModelSize, OfficialWorkflowDto } from '@bitten/contracts';
import { BError, BIcon, BMediaTile, BPressButton, BSegmented, locale, t, useModal } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { bytes } from '../lib/format';
import {
  autoOpensAfterGet,
  fitFor,
  knownBytes,
  localized,
  modelKey,
  sheetPlan,
  statusOf,
  type TemplateAct,
  type TemplateLang,
  type useOfficialTemplates,
  withSizes,
} from '../lib/officialTemplates';
import ModelLinkPicker from './ModelLinkPicker.vue';
import TemplateFit from './TemplateFit.vue';
import TemplateFold from './TemplateFold.vue';
import TemplateModels from './TemplateModels.vue';

const props = defineProps<{
  item: OfficialWorkflowDto;
  thumb?: string | undefined;
  official: ReturnType<typeof useOfficialTemplates>;
}>();
const emit = defineEmits<{ close: []; open: [] }>();
const o = props.official;
const root = ref<HTMLElement>();
const linkingKey = ref<string>();
const linkTarget = computed(() => {
  const m = props.item.models.find((x) => modelKey(x) === linkingKey.value);
  return m?.directory ? { ...m, directory: m.directory } : undefined;
});
const endLink = () => {
  linkingKey.value = undefined;
};
useModal(root, {
  initialFocus: () => root.value,
  close: () => {
    if (linkTarget.value) endLink();
    else emit('close');
  },
});
watch(() => props.item.path, endLink);

const LANG_KEY = 'bitten.templateLang';
const saved = localStorage.getItem(LANG_KEY);
const lang = ref<TemplateLang>(saved === 'en' || saved === 'ko' ? saved : locale());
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
// 크기는 원격 머리만 읽어 따로 받는다(목록을 느리게 하지 않음). 늦게 온 이전 템플릿 답은 버린다.
const sizes = ref<OfficialModelSize[]>([]);
const sizing = ref(false);
watch(
  () => props.item.path,
  async (path) => {
    sizes.value = [];
    if (!props.item.models.length) return;
    sizing.value = true;
    const got = await o.sizes(path).catch(() => []);
    if (path !== props.item.path) return;
    sizes.value = got;
    sizing.value = false;
  },
  { immediate: true },
);
const sized = computed(() => ({ ...props.item, models: withSizes(props.item.models, sizes.value) }));
const hw = computed(() => o.hardware.value);
const showFit = computed(
  () => sized.value.models.length > 0 && (hw.value.vram !== undefined || hw.value.ram !== undefined),
);
const fit = computed(() => fitFor(sized.value.models, hw.value));
const plan = computed(() => sheetPlan(sized.value));
const planBytes = computed(() => knownBytes(plan.value.models));
const ACT: Record<TemplateAct, string> = {
  openNow: t('official.sheet.openNow'),
  update: t('official.item.update'),
  open: t('official.sheet.open'),
  openAnyway: t('official.sheet.openAnyway'),
};
const meta = computed(() =>
  [text.value.group, props.item.api ? t('official.card.apiFact') : undefined].filter(Boolean).join(' · '),
);
const anyMissing = computed(() => props.item.models.some((m) => !m.present));
// 두 질문을 나눠 답한다: "이 PC에서 돌아가나?"(판정)와 "무엇을 받아야 하나?"(모델). 둘 다 결론 한 줄로 접어 그림·설명을 먼저 보인다.
// 받기는 아래 주 버튼이 맡으므로 목록을 펼쳐 둘 필요가 없다. 펼침은 템플릿마다 새로 시작(이전 선택을 끌고 오지 않음).
const ready = computed(
  () => sized.value.models.filter((m) => statusOf(m) === 'ready' || statusOf(m) === 'linked').length,
);
const allReady = computed(() => ready.value === props.item.models.length);
const fitState = computed(() => fit.value?.fit ?? (sizing.value ? 'checking' : 'unknown'));
const FIT_TONE = { roomy: 'ok', tight: 'warn', short: 'warn', checking: 'busy', unknown: 'idle' } as const;
const VERDICT = {
  roomy: 'official.fit.roomy',
  tight: 'official.fit.tight',
  short: 'official.fit.short',
  checking: 'official.fit.checking',
  unknown: 'official.fit.unknown',
} as const;
const modelSummary = computed(() => {
  const count = t('official.sheet.ready', { ready: ready.value, total: props.item.models.length });
  return !allReady.value && planBytes.value !== undefined ? `${count} · ${bytes(planBytes.value)}` : count;
});
const fitOpen = ref(false);
const modelsOpen = ref(false);
watch(
  () => props.item.path,
  () => {
    fitOpen.value = false;
    modelsOpen.value = false;
  },
);
async function act() {
  const { template, needsGet } = plan.value;
  if (!needsGet) return emit('open');
  await o.get([props.item.path]);
  if (template !== 'update' && autoOpensAfterGet(!o.error.value, linkTarget.value !== undefined)) emit('open');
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
          <div class="panel">
          <div class="title-row">
            <h2 class="name">{{ text.title }}</h2>
            <BSegmented v-if="hasKo" class="lang" :model-value="lang" :label="t('official.sheet.lang')" :options="langs" @update:model-value="setLang" />
          </div>
          <p v-if="meta" class="meta">{{ meta }}</p>
          <p v-if="text.description" class="desc" :lang="hasKo ? lang : 'en'">{{ text.description }}</p>

          <BError :text="o.modelError.value" />
          <div v-if="item.models.length" class="checks">
            <TemplateFold v-if="showFit" v-model:open="fitOpen" :tone="FIT_TONE[fitState]" :title="t(VERDICT[fitState])" :summary="t('official.fit.title')" :foldable="fit !== undefined">
              <template #pip>
                <svg v-if="fitState === 'roomy'" class="tick" viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
                <BIcon v-else-if="fitState === 'tight' || fitState === 'short'" name="alert" :size="13" />
              </template>
              <TemplateFit :key="String(fitOpen)" bare :fit="fit" :checking="sizing" />
            </TemplateFold>
            <TemplateFold v-model:open="modelsOpen" :tone="allReady ? 'ok' : 'idle'" :title="t('official.sheet.models')" :summary="modelSummary" foldable>
              <template #pip>
                <svg v-if="allReady" class="tick" viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
              </template>
              <TemplateModels bare :models="sized.models" :official="o" @link="(m) => (linkingKey = modelKey(m))" />
            </TemplateFold>
          </div>
          <p v-if="anyMissing" class="hint">
            {{ t('official.sheet.hint') }}
            <BPressButton variant="plain" class="rescan" :loading="o.refreshing.value" @click="o.reload()">{{ t('official.sheet.rescan') }}</BPressButton>
          </p>
          </div>
        </template>
      </div>
      <template v-if="!linkTarget">
        <BError :text="o.error.value" />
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
.scrim{position:fixed;inset:0;z-index:30;display:flex;align-items:flex-end;justify-content:center;background:var(--scrim);transition:opacity var(--dur-fade) ease}
.sheet{position:relative;width:100%;max-width:520px;max-height:min(90dvh,880px);display:flex;flex-direction:column;overflow:hidden;border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas);box-shadow:0 -1px 0 color-mix(in srgb,var(--ink) 6%,transparent);transition:transform var(--dur-slow) cubic-bezier(.32,.72,0,1)}
@starting-style{.scrim{opacity:0}.sheet{transform:translateY(100%)}}
.grab{position:absolute;top:7px;left:50%;translate:-50% 0;z-index:3;width:36px;height:5px;border-radius:var(--r-pill);background:var(--on-tint);opacity:.6}
.sheet:focus{outline:none}
.close{position:absolute;top:6px;right:6px;z-index:3}
.body{display:flex;flex-direction:column;min-height:0;padding:0 20px 8px}
.body.linking{padding-top:20px}
.sheet.linking{height:min(90dvh,880px)}
.sheet.linking .body{flex:1}
.art{position:sticky;top:0;z-index:0;margin:0 -20px;animation:recede linear both;animation-timeline:scroll(nearest);animation-range:0 240px}
/* 본문이 그림 위로 올라온다: 그림은 밀려 사라지지 않고 뒤에서 살짝 물러나 맥락으로 남는다(스크롤 연동, 합성 속성만). */
@keyframes recede{to{transform:scale(.94);opacity:.55;filter:saturate(.8)}}
.panel{position:relative;z-index:1;display:flex;flex-direction:column;margin:-20px -20px 0;padding:20px 20px 4px;border-radius:var(--r-sheet) var(--r-sheet) 0 0;background:var(--canvas);box-shadow:0 -8px 24px -12px color-mix(in srgb,var(--ink) 25%,transparent)}
.checks{display:grid;gap:10px;margin-top:16px}
.checks>:nth-child(2){--d:90ms}
.tick path{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:draw 380ms var(--ease-out) calc(var(--d,0ms) + 260ms) forwards}
@keyframes draw{to{stroke-dashoffset:0}}
@media (prefers-reduced-motion:reduce){.art{animation:none}.tick path{animation:none;stroke-dashoffset:0}}
.title-row{display:flex;align-items:center;gap:12px;padding-right:34px}
.title-row .name{flex:1;min-width:0}
.lang{flex:none;width:104px}
.name{margin:0;font-size:var(--fs-headline);font-weight:700;line-height:1.2;letter-spacing:-.022em;text-wrap:balance}
.meta{margin:4px 0 0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.desc{margin:12px 0 4px;font-size:var(--fs-body);line-height:1.5;color:color-mix(in srgb,var(--ink) 82%,transparent);text-wrap:pretty}
.hint{margin:10px 2px 0;font-size:var(--fs-caption);line-height:1.5;color:var(--ink-muted)}
.rescan{min-height:28px;padding:0 4px;font-size:var(--fs-caption);font-weight:600;color:var(--tint-ink)}
.b-err{display:flex;align-items:center;gap:6px;margin:8px 20px 0}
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
