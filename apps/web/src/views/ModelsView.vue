<script setup lang="ts">
import { MODEL_FILES_LIMIT, type ModelFileDto, type ModelKindDto } from '@bitten/contracts';
import { BIcon, BListGroup, BListRow, BPressButton, BSearch, BTile } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { api } from '../lib/api';
import { bytes } from '../lib/format';
import { kindLabel, toRow } from '../lib/modelLibrary';
import { backTo } from '../lib/nav';
import { useBitten } from '../lib/store';

/** HOST-003 모델 라이브러리: 종류 → 파일 목록(쪽 단위). 검색은 host가 하고 화면은 받은 쪽만 그린다. 뒤로는 한 단계 위. */
const { state } = useBitten();
const engineLabels = computed(() => Object.fromEntries(state.engines.map((e) => [e.id, e.label])));

const kinds = ref<ModelKindDto[] | null>(null);
const kind = ref<string>();
const query = ref('');
const files = ref<ModelFileDto[]>([]);
const total = ref(0);
const loading = ref(false);
const failed = ref(false);

const q = computed(() => query.value.trim());
/** 종류 목록을 보일 때: 종류를 고르지 않았고 검색어도 없다. */
const atKinds = computed(() => !kind.value && !q.value);
const title = computed(() => (kind.value ? kindLabel(kind.value) : '모델 라이브러리'));
const rows = computed(() => files.value.map((f) => toRow(f, engineLabels.value)));
const kindMeta = (k: ModelKindDto) => (k.unknown === k.files ? `${k.files}개` : `${k.files}개 · ${bytes(k.bytes)}`);

async function loadKinds() {
  failed.value = false;
  try {
    kinds.value = await api.modelKinds();
  } catch {
    failed.value = true;
  }
}

/** 늦게 온 응답이 새 검색 결과를 덮지 않게 요청마다 번호를 붙인다. */
let ticket = 0;
async function loadFiles(append: boolean) {
  const my = ++ticket;
  loading.value = true;
  failed.value = false;
  try {
    const page = await api.modelFiles({
      ...(kind.value ? { kind: kind.value } : {}),
      q: q.value,
      offset: append ? files.value.length : 0,
      limit: MODEL_FILES_LIMIT.default,
    });
    if (my !== ticket) return;
    files.value = append ? [...files.value, ...page.items] : page.items;
    total.value = page.total;
  } catch {
    if (my === ticket) failed.value = true;
  } finally {
    if (my === ticket) loading.value = false;
  }
}

const SEARCH_DELAY_MS = 250;
let timer: ReturnType<typeof setTimeout> | undefined;
watch(q, () => {
  clearTimeout(timer);
  if (atKinds.value) return;
  timer = setTimeout(() => void loadFiles(false), SEARCH_DELAY_MS);
});
onUnmounted(() => clearTimeout(timer));

function openKind(k: string) {
  kind.value = k;
  files.value = [];
  void loadFiles(false);
}
function back() {
  if (kind.value) {
    kind.value = undefined;
    if (q.value) void loadFiles(false);
    return;
  }
  backTo('settings');
}
const retry = () => (atKinds.value ? loadKinds() : loadFiles(false));
onMounted(loadKinds);
</script>
<template>
  <section class="view">
    <header class="head">
      <BPressButton shape="round" :label="kind ? '종류로' : '설정으로'" @click="back"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <h1 class="grow">{{ title }}</h1>
    </header>

    <BSearch v-model="query" label="모델 검색" :placeholder="kind ? `${title}에서 찾기` : '이름·폴더·종류로 찾기'" class="search" />
    <p v-if="failed" class="b-err msg" role="alert">
      <BIcon name="alert" :size="16" />모델 목록을 불러오지 못했어요.
      <BPressButton variant="secondary" type="button" @click="retry">다시 시도</BPressButton>
    </p>

    <template v-if="atKinds">
      <p v-if="!kinds && !failed" class="b-meta msg" role="status">모델을 세고 있어요…</p>
      <p v-else-if="kinds && !kinds.length" class="b-meta msg">ComfyUI 모델 폴더가 비어 있어요.</p>
      <BListGroup v-else-if="kinds" title="종류" :count="kinds.length">
        <BListRow v-for="k in kinds" :key="k.kind" :title="kindLabel(k.kind)" :meta="kindMeta(k)" @select="openKind(k.kind)" />
      </BListGroup>
    </template>

    <template v-else>
      <p v-if="!loading && !failed && !files.length" class="b-meta msg" role="status">
        {{ q ? `'${q}' 검색 결과가 없어요.` : '이 종류에는 파일이 없어요.' }}
      </p>
      <p v-else-if="files.length" class="b-meta msg" role="status">{{ total }}개 중 {{ files.length }}개</p>
      <BTile v-if="files.length" :span="4" class="list">
        <ul class="files">
          <li v-for="m in rows" :key="m.key" class="model">
            <span class="model-text">
              <span class="model-name" :title="m.dir ? `${m.dir}/${m.base}` : m.base">{{ m.base }}</span>
              <span v-if="m.dir || m.only" class="model-meta">{{ [m.dir, m.only].filter(Boolean).join(' · ') }}</span>
            </span>
            <span class="size">{{ m.bytes === undefined ? '—' : bytes(m.bytes) }}</span>
          </li>
        </ul>
        <div v-if="files.length < total" class="more">
          <BPressButton variant="secondary" type="button" :loading="loading" @click="loadFiles(true)">
            {{ Math.min(MODEL_FILES_LIMIT.default, total - files.length) }}개 더 보기
          </BPressButton>
        </div>
      </BTile>
    </template>
  </section>
</template>
<style scoped>
.view{max-width:720px;margin-inline:auto}
.head{display:flex;align-items:center;gap:10px}
.grow{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.back{transform:rotate(180deg)}
.search{margin:12px 0 8px}
.msg{margin:8px 2px;display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}
.files{list-style:none;margin:0;padding:0}
.model{display:flex;align-items:center;gap:12px;min-height:var(--touch);padding:6px 0}
.model+.model{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent)}
.model-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.model-name{font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.model-meta{font-size:var(--fs-footnote);color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap;font-size:var(--fs-footnote)}
.more{margin-top:8px}
</style>
