<script setup lang="ts">
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { BChip, BIcon, BPalette, BPressButton, BSearch, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { api } from '../lib/api';
import { officialWorkflowId, type useOfficialTemplates } from '../lib/officialTemplates';
import {
  activePicks,
  clearPicks,
  createTemplateFinder,
  kindsOf,
  setPick,
  type TemplateFilter,
  type TemplateKind,
  togglePick,
} from '../lib/templateFilter';
import { KIND_ICON, KIND_LABEL, pickLabel } from '../lib/templateLabels';
import TemplateCard from './TemplateCard.vue';
import TemplateFilterSheet from './TemplateFilterSheet.vue';
import TemplateSheet from './TemplateSheet.vue';

/**
 * WF-002 공식 템플릿 찾기(#workflow/templates). App Store·사진 앱 문법:
 * 고르는 근거는 그림이다 → 썸네일 카드 격자(휴대폰 2열, 넓으면 더). 카드에는 제목과 사실 하나만.
 * 분류는 검색 아래 팔레트 하나에 다 보이고, 나머지 조건과 정렬은 검색 옆 버튼의 시트 한 장에 모은다. 켠 조건은 목록 위 칩으로 남아 바로 뺀다.
 * 받기·모델 목록·설명은 카드를 누르면 올라오는 시트에서 한 번에 본다.
 */
const props = defineProps<{ official: ReturnType<typeof useOfficialTemplates>; engine: string }>();
const emit = defineEmits<{ back: []; open: [id: string] }>();
const o = props.official;
const PAGE = 24;

const find = defineModel<TemplateFilter>('find', { required: true });
const filtering = ref(false);
const filterBtn = ref<{ $el: HTMLElement }>();
const shown = ref(PAGE);
// 조건이 바뀌면 새 결과의 처음부터 본다.
watch(
  find,
  () => {
    shown.value = PAGE;
    if (scrollY > 0) scrollTo({ top: 0, behavior: 'instant' });
  },
  { deep: true },
);

const finder = computed(() => createTemplateFinder(o.items.value));
const answer = computed(() => finder.value.ask(find.value));
const hits = computed(() => answer.value.hits);
/** 켠 조건을 하나씩 빼는 칩. */
const active = computed(() => activePicks(find.value).map((p) => ({ ...p, name: pickLabel(p.facet, p.value) })));
const kinds = computed(() =>
  kindsOf(finder.value).map((value) => ({
    value,
    label: KIND_LABEL[value],
    icon: KIND_ICON[value],
    count: answer.value.counts.kind.get(value) ?? 0,
  })),
);
const kind = computed({
  get: () => find.value.picks.kind[0] as TemplateKind | undefined,
  set: (value) => setPick(find.value, 'kind', value),
});
const page = computed(() => hits.value.slice(0, shown.value));

/** 시트는 경로로 기억한다: 받기 뒤 목록이 새로 와도 같은 템플릿을 계속 보인다. */
const openPath = ref<string>();
const selected = computed(() => o.items.value.find((i) => i.path === openPath.value));

const thumb = (i: OfficialWorkflowDto) => (i.thumb ? api.officialThumbUrl(props.engine, i.thumb) : undefined);
</script>
<template>
  <section class="catalog">
    <header class="head">
      <BPressButton shape="round" :label="t('official.page.back')" @click="emit('back')"><BIcon name="chevron" class="flip" :size="20" /></BPressButton>
      <h1 class="title">{{ t('official.page.title') }}</h1>
    </header>

    <div class="tools">
      <div class="search-row">
        <BSearch v-model="find.query" class="search" :label="t('official.search.label')" :placeholder="t('official.search.placeholder')" />
        <span class="filter">
          <BPressButton ref="filterBtn" shape="round" aria-haspopup="dialog" :aria-expanded="filtering" :disabled="!o.items.value.length"
            :label="active.length ? t('official.filter.openActive', { count: active.length }) : t('official.filter.open')" @click="filtering = true">
            <BIcon name="filter" :size="20" />
          </BPressButton>
          <span v-if="active.length" class="dot" aria-hidden="true">{{ active.length }}</span>
        </span>
      </div>
      <BPalette v-if="kinds.length" v-model="kind" :label="t('official.filter.label')" :options="kinds" />
    </div>

    <p v-if="o.error.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.error.value }}</p>
    <!-- 불러오는 동안은 글자 대신 카드 자리 그대로의 뼈대(스켈레톤): 다 오면 같은 자리에 내용이 들어앉는다. -->
    <ul v-if="!o.loaded.value" class="grid" role="status" :aria-label="t('official.list.loading')">
      <li v-for="n in 12" :key="n" aria-hidden="true">
        <span class="sk sk-art" />
        <span class="sk sk-line" />
        <span class="sk sk-line short" />
      </li>
    </ul>
    <p v-else-if="!o.items.value.length" class="b-meta">{{ t('official.list.empty') }}</p>
    <template v-else>
      <div class="result">
        <p class="total" role="status">{{ t('official.filter.count', { count: hits.length }) }}</p>
        <div v-if="active.length" class="b-chips b-scroll-x tokens">
          <BChip v-for="k in active" :key="`${k.facet}:${k.value}`" pressed :aria-label="t('official.filter.remove', { name: k.name })" @toggle="togglePick(find, k.facet, k.value)">
            {{ k.name }}<BIcon name="close" :size="14" />
          </BChip>
        </div>
      </div>
      <div v-if="!hits.length" class="none">
        <p>{{ find.query.trim() ? t('official.list.none', { query: find.query.trim() }) : t('official.list.noneHere') }}</p>
        <BPressButton v-if="active.length" @click="clearPicks(find)">{{ t('official.filter.clearAll') }}</BPressButton>
      </div>
    </template>

    <ul v-if="page.length" class="grid">
      <TemplateCard v-for="i in page" :key="i.path" :item="i" :sort="find.sort" :thumb="thumb(i)" @select="openPath = i.path" />
    </ul>
    <BPressButton v-if="hits.length > shown" variant="secondary" class="more" @click="shown += PAGE">
      {{ t('official.list.more', { count: Math.min(PAGE, hits.length - shown) }) }}
    </BPressButton>

    <Transition name="v-sheet">
      <TemplateFilterSheet v-if="filtering" v-model:find="find" :finder="finder" :answer="answer" :anchor="filterBtn?.$el" @close="filtering = false" />
    </Transition>
    <TemplateSheet v-if="selected" :item="selected" :thumb="thumb(selected)" :official="o"
      @close="openPath = undefined" @open="emit('open', officialWorkflowId(engine, selected.path))" />
  </section>
</template>
<style scoped>
.head{display:flex;align-items:center;gap:10px}
.title{flex:1;min-width:0;margin:0}
.flip{transform:rotate(180deg)}
/* 찾기와 분류는 목록을 내려도 엄지 닿는 곳에 남는다. 바탕은 화면색으로 깔아 카드가 비치지 않게. */
.tools{position:sticky;top:0;z-index:3;display:grid;gap:10px;margin:14px calc(var(--pad-screen) * -1) 4px;padding:10px var(--pad-screen);background:var(--canvas)}
.search-row{display:flex;align-items:center;gap:10px}
.search{flex:1;min-width:0}
.filter{position:relative;flex:none;display:grid}
.dot{position:absolute;top:-2px;right:-2px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;display:grid;place-items:center;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);font-size:var(--fs-caption);font-weight:700;pointer-events:none}
.result{display:flex;align-items:center;gap:12px;min-height:var(--touch);margin-top:4px}
.total{flex:none;margin:0 2px;font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.tokens{flex:1;min-width:0;margin-right:calc(var(--pad-screen) * -1);padding-right:var(--pad-screen)}
.none{display:grid;justify-items:center;gap:16px;padding:48px 16px;text-align:center;color:var(--ink-muted)}
.none p{margin:0}
.b-err,.b-meta{display:flex;align-items:center;gap:6px;margin:8px 2px}
/* 휴대폰 2열 → 넓어지면 칸 수만 는다(기기 구간이 아니라 칸 최소 폭으로). */
.grid{list-style:none;margin:8px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:20px 12px}
/* 뼈대: 카드와 같은 크기·모서리, 은은한 광택이 한 방향으로 흐른다(움직임 줄이기면 멈춘 회색). */
.sk{display:block;border-radius:var(--r-control);background:linear-gradient(110deg,color-mix(in srgb,var(--ink) 6%,transparent) 30%,color-mix(in srgb,var(--ink) 12%,transparent) 50%,color-mix(in srgb,var(--ink) 6%,transparent) 70%);background-size:250% 100%;animation:sk var(--dur-loop) linear infinite}
.sk-art{aspect-ratio:1;border-radius:calc(var(--r-tile) * .7)}
.sk-line{height:12px;margin:10px 2px 0;width:85%}
.sk-line.short{width:45%;margin-top:6px}
@keyframes sk{from{background-position:120% 0}to{background-position:-120% 0}}
@media (prefers-reduced-motion:reduce){.sk{animation:none}}
.more{display:flex;margin:20px auto 0}
@media (min-width:720px){.grid{grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:24px 16px}}
</style>
