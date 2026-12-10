<script setup lang="ts">
import type { ModelFileDto, ModelFileSort } from '@bitten/contracts';
import { BIcon, BListRow, BPressButton, BSearch, BToggle, t } from '@bitten/ui';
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
    <header class="nav">
      <BPressButton shape="round" variant="plain" class="back" :label="t('official.link.back')" @click="emit('back')"><BIcon name="back" :size="20" /></BPressButton>
      <h2 class="title">{{ t('official.link.title') }}</h2>
    </header>
    <div class="lead">
      <p class="for">{{ model.name }}</p>
      <p class="sub">{{ model.directory }}<template v-if="uses > 1"> · {{ t('official.link.uses', { count: uses }) }}</template></p>
    </div>

    <div v-if="model.linked" class="group">
      <div class="current">
        <span class="mark" aria-hidden="true"><BIcon name="check" :size="11" /></span>
        <span class="c-text"><span class="cap">{{ t('official.link.current') }}</span><span class="c-name">{{ model.linked }}</span></span>
        <BPressButton variant="plain" class="unlink" :loading="o.refreshing.value" @click="pick(null)">{{ t('official.link.unlink') }}</BPressButton>
      </div>
    </div>

    <section v-if="recent.length" :aria-label="t('official.link.recent')">
      <h3 class="head">{{ t('official.link.recent') }}</h3>
      <ul class="group rows">
        <BListRow v-for="f in recent" :key="f" :title="f" @select="pick(f)" />
      </ul>
    </section>

    <div class="find">
      <BSearch v-model="q" :label="t('official.link.search')" :placeholder="everywhere ? t('official.link.search') : t('official.link.here', { folder: model.directory })" />
      <label class="scope">
        <span class="scope-text" aria-hidden="true">{{ t('official.link.everywhere') }}</span>
        <BToggle v-model="everywhere" :label="t('official.link.everywhere')" />
      </label>
    </div>

    <p v-if="o.modelError.value" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ o.modelError.value }}</p>
    <p v-if="failed" class="empty" role="alert">{{ t('official.link.failed') }}</p>
    <p v-else-if="!loading && !files.length" class="empty">{{ t('official.link.none') }}</p>
    <ul v-if="files.length" class="group rows" :aria-busy="loading">
      <template v-for="f in files" :key="`${f.kind}/${f.name}`">
        <BListRow v-if="usable(f)" v-bind="rowOf(f)" @select="pick(f.name)" />
        <li v-else class="away">
          <span class="f-name">{{ f.name }}</span>
          <span class="f-meta">{{ t('official.link.elsewhere', { folder: f.kind, need: model.directory }) }}</span>
        </li>
      </template>
    </ul>
    <BPressButton v-if="files.length < total" variant="plain" class="more" :loading="loading" @click="more">{{ t('official.link.more') }}</BPressButton>
  </section>
</template>
<style scoped>
/* 같은 시트 안의 다음 단계(iOS 내비게이션 푸시): 옆에서 밀려 들어오고, 키가 갑자기 줄지 않게 최소 높이. 동작 줄이기에서는 --dur-base가 0. */
.picker{display:grid;gap:18px;align-content:start;min-height:min(64dvh,560px);animation:push var(--dur-base) var(--ease-out)}
@keyframes push{from{opacity:0;transform:translateX(24px)}}
.nav{position:relative;display:flex;align-items:center;justify-content:center;min-height:var(--touch);margin:-8px -8px -6px}
.back{position:absolute;left:0;color:var(--tint-ink)}
.title{margin:0;font-size:var(--fs-title);font-weight:600;letter-spacing:-.01em}
.lead{text-align:center}
.for{margin:0;font-size:var(--fs-headline);font-weight:700;letter-spacing:-.022em;line-height:1.2;overflow-wrap:anywhere}
.sub{margin:4px 0 0;font-size:var(--fs-footnote);color:var(--ink-muted)}
/* 묶은 목록 판: 템플릿 시트의 '필요한 모델'과 같은 판. */
.group{margin:0;padding:0;list-style:none;border-radius:var(--r-control);background:color-mix(in srgb,var(--ink) 4.5%,transparent);overflow:hidden}
.rows{--pad-tile:14px;--glyph:0px;--glyph-gap:0px}
.head{margin:0 4px 7px;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.current{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 6px 8px 14px}
.mark{flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--success);color:var(--on-tint)}
.c-text{flex:1;min-width:0;display:grid;gap:2px}
.cap{font-size:var(--fs-footnote);color:var(--success);font-weight:500}
.c-name{font-size:var(--fs-body);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.unlink{min-height:36px;padding:0 10px;font-size:var(--fs-footnote);color:var(--danger)}
.find{display:grid;gap:4px}
.scope{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:var(--touch);padding:0 4px}
.scope-text{font-size:var(--fs-footnote);color:var(--ink-muted)}
/* 다른 폴더의 파일: 보이되 누를 수 없다(엔진이 읽지 못한다). */
.away{position:relative;display:grid;gap:2px;padding:10px 14px}
.away::before{content:'';position:absolute;top:0;left:14px;right:0;border-top:.5px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.away .f-name{color:var(--ink-muted)}
.f-name{font-size:var(--fs-body);overflow-wrap:anywhere}
.f-meta{font-size:var(--fs-footnote);color:var(--ink-muted)}
.empty{margin:0;text-align:center;font-size:var(--fs-footnote);color:var(--ink-muted)}
.more{justify-self:center;color:var(--tint-ink)}
.b-err{display:flex;align-items:center;gap:6px;margin:0}
</style>
