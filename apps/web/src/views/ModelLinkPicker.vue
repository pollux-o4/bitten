<script setup lang="ts">
import {
  MODEL_DIR_ROOT,
  type ModelDirDto,
  type ModelFileDto,
  type ModelFileSort,
  splitModelName,
} from '@bitten/contracts';
import { BError, BIcon, BListRow, BPressButton, BSearch, BToggle, t } from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import { bytes } from '../lib/format';
import type { OfficialModel, useOfficialTemplates } from '../lib/officialTemplates';
import { useModelFiles } from '../lib/useModelFiles';

const props = defineProps<{
  model: OfficialModel & { directory: string };
  official: ReturnType<typeof useOfficialTemplates>;
}>();
const emit = defineEmits<{ back: [] }>();
const o = props.official;

const q = ref('');
const everywhere = ref(false);
const folder = ref<string>();
const browsing = computed(() => !everywhere.value && !q.value.trim());
const dir = ref<string | undefined>();
const { files, total, dirs, loading, failed, more, reload } = useModelFiles({
  kind: computed(() => (everywhere.value ? undefined : props.model.directory)),
  q: computed(() => q.value.trim()),
  dir,
  sort: ref<ModelFileSort>('name'),
  active: ref(true),
});
watch(
  [browsing, folder],
  () => {
    dir.value = browsing.value ? (folder.value ?? MODEL_DIR_ROOT) : undefined;
  },
  { immediate: true },
);
// 목록 도착 후 전환해 빈 상태 튐 방지
const view = ref<string | undefined>(folder.value);
const push = ref<'fwd' | 'back'>('fwd');
watch(loading, (busy) => {
  if (busy || view.value === folder.value) return;
  push.value = folder.value === undefined ? 'back' : 'fwd';
  view.value = folder.value;
});
const folders = computed<readonly ModelDirDto[]>(() =>
  browsing.value && view.value === undefined ? dirs.value.filter((d) => d.dir !== MODEL_DIR_ROOT) : [],
);
// 서버가 전체를 돌려줄 수 있어 맨 위 파일만 남김
const shown = computed(() =>
  browsing.value && view.value === undefined
    ? files.value.filter((f) => splitModelName(f.name).top === MODEL_DIR_ROOT)
    : files.value,
);
const folderMeta = (d: ModelDirDto) => t('official.link.folderMeta', { count: d.files, size: bytes(d.bytes) });
function goBack() {
  if (folder.value !== undefined) folder.value = undefined;
  else emit('back');
}
async function rescan() {
  await o.reload();
  await reload();
}

const uses = computed(() => o.usage.value.uses.get(props.model.name) ?? 1);
const recent = computed(() =>
  (o.usage.value.recent.get(props.model.directory) ?? []).filter((f) => f !== props.model.linked),
);
const usable = (f: ModelFileDto) => f.kind === props.model.directory;
function rowOf(f: ModelFileDto): { title: string; meta?: string; icon?: 'check' } {
  const title = browsing.value ? splitModelName(f.name).base : f.name;
  if (f.name === props.model.linked) return { title, meta: t('official.link.current'), icon: 'check' };
  return f.bytes === undefined ? { title } : { title, meta: bytes(f.bytes) };
}

async function pick(file: string | null) {
  await o.link(props.model.name, file);
  if (!o.modelError.value) emit('back');
}
</script>
<template>
  <section class="picker" :aria-label="t('official.link.title')">
    <header class="nav">
      <BPressButton shape="round" variant="plain" class="back" :label="view ? model.directory : t('official.link.back')" @click="goBack"><BIcon name="back" :size="20" /></BPressButton>
      <h2 class="title">{{ view ?? t('official.link.title') }}</h2>
    </header>
    <div class="lead">
      <p class="for">{{ model.name }}</p>
      <p class="sub">{{ view ? `${model.directory} / ${view}` : model.directory }}<template v-if="uses > 1"> · {{ t('official.link.uses', { count: uses }) }}</template></p>
    </div>

    <div v-if="model.linked" class="group">
      <div class="current">
        <span class="mark" aria-hidden="true"><BIcon name="check" :size="11" /></span>
        <span class="c-text"><span class="cap">{{ t('official.link.current') }}</span><span class="c-name">{{ model.linked }}</span></span>
        <BPressButton variant="plain" class="unlink" :loading="o.refreshing.value" @click="pick(null)">{{ t('official.link.unlink') }}</BPressButton>
      </div>
    </div>

    <section v-if="recent.length && !view" :aria-label="t('official.link.recent')">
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

    <BError :text="o.modelError.value" />
    <Transition :name="push === 'fwd' ? 'v-push-fwd' : 'v-push-back'" mode="out-in">
      <div :key="view ?? MODEL_DIR_ROOT" class="pane">
      <p v-if="failed" class="empty" role="alert">{{ t('official.link.failed') }}</p>
      <p v-else-if="!loading && !shown.length && !folders.length" class="empty">{{ t('official.link.none') }}</p>
      <ul v-if="folders.length" class="group rows folders" :aria-label="t('official.link.folders')">
        <BListRow v-for="d in folders" :key="d.dir" icon="folder" :title="d.dir" :meta="folderMeta(d)" @select="folder = d.dir" />
      </ul>
      <ul v-if="shown.length" class="group rows" :aria-busy="loading">
        <template v-for="f in shown" :key="`${f.kind}/${f.name}`">
          <BListRow v-if="usable(f)" v-bind="rowOf(f)" @select="pick(f.name)" />
          <li v-else class="away">
            <span class="f-name">{{ f.name }}</span>
            <span class="f-meta">{{ t('official.link.elsewhere', { folder: f.kind, need: model.directory }) }}</span>
          </li>
        </template>
      </ul>
      <BPressButton v-if="shown.length === files.length && files.length < total" variant="plain" class="more" :loading="loading" @click="more">{{ t('official.link.more') }}</BPressButton>
      </div>
    </Transition>
    <p class="hint">
      {{ t('official.link.missing') }}
      <BPressButton variant="plain" class="rescan" :loading="o.refreshing.value" @click="rescan">{{ t('official.sheet.rescan') }}</BPressButton>
    </p>
  </section>
</template>
<style scoped>
.picker{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;align-content:start;animation:push var(--dur-base) var(--ease-out)}
@keyframes push{from{opacity:0;transform:translateX(24px)}}
.nav{position:relative;display:flex;align-items:center;justify-content:center;min-height:var(--touch);margin:-8px -8px -6px}
.back{position:absolute;left:0;color:var(--tint-ink)}
.title{margin:0;font-size:var(--fs-title);font-weight:600;letter-spacing:-.01em}
.lead{text-align:center}
.for{margin:0;font-size:var(--fs-headline);font-weight:700;letter-spacing:-.022em;line-height:1.2;overflow-wrap:anywhere}
.sub{margin:4px 0 0;font-size:var(--fs-footnote);color:var(--ink-muted)}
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
.away{position:relative;display:grid;gap:2px;padding:10px 14px}
.away::before{content:'';position:absolute;top:0;left:14px;right:0;border-top:.5px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.away .f-name{color:var(--ink-muted)}
.f-name{font-size:var(--fs-body);overflow-wrap:anywhere}
.f-meta{font-size:var(--fs-footnote);color:var(--ink-muted)}
.pane{display:grid;grid-template-columns:minmax(0,1fr);gap:18px}
.folders{--glyph:30px;--glyph-gap:12px}
.hint{margin:0 4px;font-size:var(--fs-caption);line-height:1.5;color:var(--ink-muted);text-align:center}
.rescan{min-height:28px;padding:0 4px;font-size:var(--fs-caption);font-weight:600;color:var(--tint-ink)}
.empty{margin:0;text-align:center;font-size:var(--fs-footnote);color:var(--ink-muted)}
.more{justify-self:center;color:var(--tint-ink)}
.b-err{display:flex;align-items:center;gap:6px;margin:0}
</style>
