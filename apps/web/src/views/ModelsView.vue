<script setup lang="ts">
import type { ModelFileSort, ModelKindDto } from '@bitten/contracts';
import { BEmpty, BIcon, BListGroup, BListRow, BPressButton, BSearch, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../lib/api';
import { bytes } from '../lib/format';
import { kindLabel, toRow } from '../lib/modelLibrary';
import { backTo } from '../lib/nav';
import { useBitten } from '../lib/store';
import { useModelFiles } from '../lib/useModelFiles';
import ModelFileFilters from './ModelFileFilters.vue';
import ModelFileList from './ModelFileList.vue';

/** HOST-003 모델 라이브러리: 종류 → 파일 목록(쪽 단위). 검색·필터는 host가 하고 화면은 받은 쪽만 그린다. 뒤로는 한 단계 위. */
const { state, engineLabels } = useBitten();

const kinds = ref<ModelKindDto[] | null>(null);
const kindsFailed = ref(false);
const kind = ref<string>();
const query = ref('');
const dir = ref<string>();
const sort = ref<ModelFileSort>('size');
const q = computed(() => query.value.trim());
/** 종류 목록을 보일 때: 종류를 고르지 않았고 검색어도 없다. */
const atKinds = computed(() => !kind.value && !q.value);
const fileList = useModelFiles({ kind, q, dir, sort, active: computed(() => !atKinds.value) });
const { files, total, dirs, loading } = fileList;

const title = computed(() => (kind.value ? kindLabel(kind.value) : t('models.page.title')));
/** 엔진별 GPU·RAM — 줄마다 찾지 않게 한 번 만든다. */
const hw = computed(() => {
  const ram = state.health?.ram?.total;
  return new Map(state.health?.engines.map((e) => [e.id, { vram: e.vram?.total, ram }]) ?? []);
});
const rows = computed(() => files.value.map((f) => toRow(f, engineLabels.value, (e) => hw.value.get(e))));
const filtered = computed(() => !!dir.value || !!q.value);
const failed = computed(() => (atKinds.value ? kindsFailed.value : fileList.failed.value));
const kindMeta = (k: ModelKindDto) =>
  k.unknown === k.files
    ? t('models.kind.count', { count: k.files })
    : t('models.kind.meta', { count: k.files, size: bytes(k.bytes) });

async function loadKinds() {
  kindsFailed.value = false;
  try {
    kinds.value = await api.modelKinds();
  } catch {
    kindsFailed.value = true;
  }
}
/** 종류를 바꾸면 폴더·정렬은 그 종류에 맞지 않으니 처음으로. */
function setKind(k: string | undefined) {
  kind.value = k;
  dir.value = undefined;
  sort.value = 'size';
}
function back() {
  if (kind.value) setKind(undefined);
  else backTo('settings/engine'); // 모델 라이브러리는 엔진 상세 아래
}
function clearFilters() {
  dir.value = undefined;
  query.value = '';
}
const retry = () => (atKinds.value ? loadKinds() : fileList.reload());
onMounted(loadKinds);
</script>
<template>
  <section class="view">
    <header class="head safe-top">
      <BPressButton shape="round" :label="kind ? t('models.nav.toKinds') : t('models.nav.toSettings')" @click="back"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <h1 class="grow">{{ title }}</h1>
    </header>

    <BSearch v-model="query" :label="t('models.search.label')" :placeholder="kind ? t('models.search.inKind', { kind: title }) : t('models.search.placeholder')" class="search" />
    <p v-if="failed" class="b-err msg">
      <BIcon name="alert" :size="16" />{{ t('models.list.failed') }}
      <BPressButton variant="secondary" type="button" @click="retry">{{ t('settings.action.retry') }}</BPressButton>
    </p>

    <template v-if="atKinds">
      <p v-if="!kinds && !failed" class="b-meta msg">{{ t('models.list.counting') }}</p>
      <p v-else-if="kinds && !kinds.length" class="b-meta msg">{{ t('models.folder.empty') }}</p>
      <BListGroup v-else-if="kinds" :title="t('models.kind.title')" :count="kinds.length">
        <BListRow v-for="k in kinds" :key="k.kind" :title="kindLabel(k.kind)" :meta="kindMeta(k)" @select="setKind(k.kind)" />
      </BListGroup>
    </template>

    <template v-else>
      <ModelFileFilters v-if="files.length || filtered" v-model:sort="sort" v-model:dir="dir" :total="total" :shown="files.length" :dirs="dirs" />
      <BEmpty v-if="!loading && !failed && !files.length" icon="search">
        {{ q ? t('models.search.none', { query: q }) : t('models.kind.empty') }}
        <template v-if="filtered" #action><BPressButton variant="secondary" type="button" @click="clearFilters">{{ t('models.filter.clear') }}</BPressButton></template>
      </BEmpty>
      <ModelFileList v-if="files.length" :rows="rows" :total="total" :loading="loading" :dir="dir" @more="fileList.more" />
    </template>
  </section>
</template>
<style scoped>
.view{max-width:720px;margin-inline:auto}
.head{display:flex;align-items:center;gap:10px;position:sticky;top:0;background:var(--canvas);z-index:2}
.view>.head{flex-wrap:nowrap}
.grow{padding-block:.2em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.back{transform:rotate(180deg)}
.search{margin:12px 0 8px}
.msg{margin:8px 2px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
</style>
