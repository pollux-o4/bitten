<script setup lang="ts">
import type { ModelFileDto, ModelFileSort } from '@bitten/contracts';
import { BChip, BIcon, BListRow, BPressButton, BSearch, BToggle, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { bytes } from '../lib/format';
import type { OfficialModel, useOfficialTemplates } from '../lib/officialTemplates';
import { useModelFiles } from '../lib/useModelFiles';

/**
 * WF-002 내 파일 연결: 원본 이름과 다른 이름으로 직접 받아 둔 모델을 고른다.
 * 기본은 그 모델을 읽는 종류 폴더만 보인다. 다른 폴더의 파일은 보이되 고를 수 없다(엔진이 읽지 못해 연결해도 돌지 않는다).
 * 맨 위에는 같은 폴더에서 전에 연결한 파일: 비슷한 템플릿마다 다시 찾지 않게.
 */
const props = defineProps<{
  model: OfficialModel & { directory: string };
  official: ReturnType<typeof useOfficialTemplates>;
}>();
const emit = defineEmits<{ back: [] }>();
const o = props.official;

const q = ref('');
const everywhere = ref(false);
const { files, total, loading, failed, more } = useModelFiles({
  kind: computed(() => (everywhere.value ? undefined : props.model.directory)),
  q: computed(() => q.value.trim()),
  dir: ref<string | undefined>(),
  sort: ref<ModelFileSort>('name'),
  active: ref(true),
});

const uses = computed(() => o.usage.value.uses.get(props.model.name) ?? 1);
const recent = computed(() =>
  (o.usage.value.recent.get(props.model.directory) ?? []).filter((f) => f !== props.model.linked),
);
const usable = (f: ModelFileDto) => f.kind === props.model.directory;
/** 고를 수 있는 줄: 지금 연결된 파일은 체크와 '지금 연결됨', 나머지는 크기(모르면 비움). */
function rowOf(f: ModelFileDto): { title: string; meta?: string; icon?: 'check' } {
  if (f.name === props.model.linked) return { title: f.name, meta: t('official.link.current'), icon: 'check' };
  return f.bytes === undefined ? { title: f.name } : { title: f.name, meta: bytes(f.bytes) };
}

async function pick(file: string | null) {
  await o.link(props.model.name, file);
  if (!o.modelError.value) emit('back');
}
</script>
<template>
  <section class="picker" :aria-label="t('official.link.title')">
    <header class="head">
      <BPressButton shape="round" variant="plain" :label="t('official.link.back')" @click="emit('back')"><BIcon name="back" :size="18" /></BPressButton>
      <h2 class="title">{{ t('official.link.title') }}</h2>
    </header>
    <p class="lead">
      {{ t('official.link.for', { name: model.name }) }}
      <span v-if="uses > 1" class="uses">{{ t('official.link.uses', { count: uses }) }}</span>
    </p>

    <div v-if="model.linked" class="current">
      <span class="current-text"><span class="cap">{{ t('official.link.current') }}</span>{{ model.linked }}</span>
      <BPressButton variant="secondary" :loading="o.refreshing.value" @click="pick(null)">{{ t('official.link.unlink') }}</BPressButton>
    </div>

    <section v-if="recent.length" class="recent" :aria-label="t('official.link.recent')">
      <h3 class="cap">{{ t('official.link.recent') }}</h3>
      <div class="chips">
        <BChip v-for="f in recent" :key="f" class="chip" :title="f" @toggle="pick(f)">{{ f }}</BChip>
      </div>
    </section>

    <BSearch v-model="q" :label="t('official.link.search')" :placeholder="everywhere ? t('official.link.search') : t('official.link.here', { folder: model.directory })" />
    <div class="scope">
      <span class="scope-text" aria-hidden="true">{{ t('official.link.everywhere') }}</span>
      <BToggle v-model="everywhere" :label="t('official.link.everywhere')" />
    </div>

    <p v-if="o.modelError.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.modelError.value }}</p>
    <p v-if="failed" class="empty" role="alert">{{ t('official.link.failed') }}</p>
    <p v-else-if="!loading && !files.length" class="empty">{{ t('official.link.none') }}</p>
    <ul class="files" :aria-busy="loading">
      <template v-for="f in files" :key="`${f.kind}/${f.name}`">
        <BListRow v-if="usable(f)" v-bind="rowOf(f)" @select="pick(f.name)" />
        <li v-else class="away">
          <span class="f-name">{{ f.name }}</span>
          <span class="f-meta">{{ t('official.link.elsewhere', { folder: f.kind, need: model.directory }) }}</span>
        </li>
      </template>
    </ul>
    <BPressButton v-if="files.length < total" variant="plain" :loading="loading" @click="more">{{ t('official.link.more') }}</BPressButton>
  </section>
</template>
<style scoped>
/* 시트 키가 갑자기 줄지 않게 최소 높이를 둔다. 상세 위로 옆에서 밀려 들어온다(같은 시트 안의 다음 단계라는 공간 감각). 동작 줄이기에서는 --dur-base가 0. */
.picker{display:grid;gap:10px;align-content:start;min-height:min(64dvh,560px);animation:push var(--dur-base) var(--ease-out)}
@keyframes push{from{opacity:0;transform:translateX(24px)}}
.head{display:flex;align-items:center;gap:6px;margin-left:-8px}
.title{margin:0;font-size:var(--fs-title);line-height:1.3}
.lead{margin:0;font-size:var(--fs-body);line-height:1.5;overflow-wrap:anywhere}
.uses{display:block;margin-top:2px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.cap{display:block;margin:0;font-size:var(--fs-caption);font-weight:600;color:var(--ink-muted)}
.current{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:var(--r-control);background:color-mix(in srgb,var(--success) 10%,transparent)}
.current-text{flex:1;min-width:0;font-size:var(--fs-footnote);overflow-wrap:anywhere}
.recent{display:grid;gap:6px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{max-width:100%;overflow:hidden;text-overflow:ellipsis}
.scope{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:-4px}
.scope-text{font-size:var(--fs-footnote);color:var(--ink-muted)}
.files{--pad-tile:4px;list-style:none;margin:0;padding:0;display:grid}
/* 다른 폴더의 파일: 보이되 누를 수 없다(엔진이 읽지 못한다). */
.away{display:grid;gap:2px;padding:10px 4px;border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.away .f-name{color:var(--ink-muted)}
.f-name{font-size:var(--fs-footnote);overflow-wrap:anywhere}
.f-meta{font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.empty{margin:0;font-size:var(--fs-footnote);color:var(--ink-muted)}
.b-err{display:flex;align-items:center;gap:6px;margin:0}
</style>
