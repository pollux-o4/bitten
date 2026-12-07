<script setup lang="ts">
import type { EngineConfigDto } from '@bitten/contracts';
import { BBentoGrid, BIcon, BMetricTile, BPressButton, BSegmented, BTile, BWell } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { bytes } from '../lib/format';
import { getActiveHostId, type HostProfile, loadHosts, normalizeHostUrl, saveHosts } from '../lib/hosts';
import { bySize, diskMetric, engineMetric } from '../lib/metrics';
import { useBitten } from '../lib/store';
import { loadTheme, saveTheme, switchTheme, type Theme } from '../lib/theme';

/** 설정(UI-002): 화면 테마 · host 프로필 · 엔진 · 저장 공간 · 모델 크기. */
const {
  state,
  loadStorage,
  loadEngines,
  createEngine,
  patchEngine,
  removeEngine,
  selectHost,
  setPrimaryEngine,
  reconnect,
} = useBitten();
const currentOrigin = typeof location !== 'undefined' ? location.origin : '';
const retrying = ref(false);
async function retry() {
  retrying.value = true;
  await reconnect();
  if (!state.offline) {
    void loadStorage();
    void loadEngines();
  }
  retrying.value = false;
}

const theme = ref<Theme>(loadTheme());
watch(theme, (t) => {
  saveTheme(t);
  switchTheme(t);
});
const themes = [
  { value: 'system' as const, label: '시스템' },
  { value: 'light' as const, label: '라이트' },
  { value: 'dark' as const, label: '다크' },
];

const hosts = ref<HostProfile[]>(loadHosts());
const activeHostId = ref<string>(getActiveHostId());
const hostForm = ref<{ id?: string; name: string; url: string } | null>(null);
const hostError = ref('');

const nextHostId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `host-${Date.now()}`;

async function chooseHost(id: string) {
  if (activeHostId.value === id) return;
  activeHostId.value = id;
  retrying.value = true;
  await selectHost(id);
  if (!state.offline) {
    void loadStorage();
    void loadEngines();
  }
  retrying.value = false;
}
function startAddHost() {
  hostError.value = '';
  hostForm.value = { name: '', url: '' };
}
function startEditHost(h: HostProfile) {
  hostError.value = '';
  hostForm.value = { id: h.id, name: h.name, url: h.url };
}
function cancelHost() {
  hostError.value = '';
  hostForm.value = null;
}
async function submitHost() {
  if (!hostForm.value) return;
  const name = hostForm.value.name.trim();
  const url = normalizeHostUrl(hostForm.value.url);
  if (!name) {
    hostError.value = '서버 이름을 입력해 주세요.';
    return;
  }
  if (!url) {
    hostError.value = 'http:// 또는 https:// 주소여야 합니다.';
    return;
  }
  hostError.value = '';
  const editingId = hostForm.value.id;
  const next = editingId
    ? hosts.value.map((h) => (h.id === editingId ? { ...h, name, url } : h))
    : [...hosts.value, { id: nextHostId(), name, url }];
  saveHosts(next);
  hosts.value = loadHosts();
  hostForm.value = null;
  if (editingId && activeHostId.value === editingId) {
    retrying.value = true;
    await selectHost(editingId);
    if (!state.offline) {
      void loadStorage();
      void loadEngines();
    }
    retrying.value = false;
  }
}
async function deleteHost(id: string) {
  if (id === 'default') return;
  const wasActive = activeHostId.value === id;
  if (hostForm.value?.id === id) cancelHost();
  saveHosts(hosts.value.filter((h) => h.id !== id));
  hosts.value = loadHosts();
  activeHostId.value = getActiveHostId();
  if (wasActive) {
    retrying.value = true;
    await selectHost(activeHostId.value);
    if (!state.offline) {
      void loadStorage();
      void loadEngines();
    }
    retrying.value = false;
  }
}

const engineForm = ref<{ id?: string; label: string; url: string } | null>(null);
const engineError = ref('');
const engineBusy = ref(false);

function startAddEngine() {
  engineError.value = '';
  engineForm.value = { label: '', url: '' };
}
function startEditEngine(e: EngineConfigDto) {
  engineError.value = '';
  engineForm.value = { id: e.id, label: e.label, url: e.url };
}
function cancelEngine() {
  engineError.value = '';
  engineForm.value = null;
}
async function submitEngine() {
  if (!engineForm.value || engineBusy.value) return;
  const label = engineForm.value.label.trim();
  const url = normalizeHostUrl(engineForm.value.url);
  if (!label) {
    engineError.value = '엔진 이름을 입력해 주세요.';
    return;
  }
  if (!url) {
    engineError.value = 'http:// 또는 https:// 주소여야 합니다.';
    return;
  }
  engineError.value = '';
  engineBusy.value = true;
  const editingId = engineForm.value.id;
  const res = editingId ? await patchEngine(editingId, { label, url }) : await createEngine({ label, url });
  engineBusy.value = false;
  if (res) engineForm.value = null;
}
async function deleteEngine(id: string) {
  if (engineBusy.value) return;
  if (engineForm.value?.id === id) cancelEngine();
  engineError.value = '';
  engineBusy.value = true;
  await removeEngine(id);
  engineBusy.value = false;
}

const STORAGE_POLL_MS = 30_000; // 디스크는 천천히 바뀐다
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  if (!state.offline) {
    void loadStorage();
    void loadEngines();
  }
  timer = setInterval(() => {
    if (!state.offline) void loadStorage();
  }, STORAGE_POLL_MS);
});
onUnmounted(() => clearInterval(timer));
watch(
  () => state.offline,
  (offline) => {
    if (!offline) {
      void loadStorage();
      void loadEngines();
    }
  },
);

const tiles = computed(() => [
  ...(state.health?.engines ?? []).map((e) => ({ key: `engine-${e.id}`, metric: engineMetric(e) })),
  ...(state.storage?.disks ?? []).map((d) => ({ key: `disk-${d.engine}`, metric: diskMetric(d) })),
]);
const models = computed(() => bySize(state.storage?.models ?? []));
const engineChoices = computed(() => [
  { value: 'auto', label: '자동' },
  ...(state.health?.engines ?? []).map((e) => ({ value: e.id, label: e.label })),
]);
const primaryEngine = computed({
  get: () => (engineChoices.value.some((o) => o.value === state.primaryEngine) ? state.primaryEngine : 'auto'),
  set: (v: string) => setPrimaryEngine(v),
});
</script>
<template>
  <section class="view">
    <header class="head"><h1>설정</h1></header>
    <BBentoGrid>
      <BTile :span="4" label="화면 테마">
        <BSegmented v-model="theme" label="화면 테마" :options="themes" class="seg" />
      </BTile>

      <template v-if="!state.offline">
        <BTile :span="4" label="ComfyUI">
          <div v-if="engineChoices.length > 2" class="primary-pick">
            <span class="pick-label">기본 실행 엔진</span>
            <BSegmented v-model="primaryEngine" label="기본 실행 엔진" :options="engineChoices" class="seg" />
          </div>
          <ul v-if="state.engines.length" class="list">
            <li v-for="e in state.engines" :key="e.id" class="item-row">
              <div class="item-info">
                <span class="item-name">{{ e.label }}</span>
                <span class="item-url">{{ e.url }}</span>
              </div>
              <span v-if="!e.managed" class="item-fixed">환경변수 고정</span>
              <div v-else class="item-actions">
                <BPressButton variant="secondary" type="button" @click="startEditEngine(e)">편집</BPressButton>
                <BPressButton variant="secondary" type="button" :disabled="engineBusy" @click="deleteEngine(e.id)">
                  삭제
                </BPressButton>
              </div>
            </li>
          </ul>
          <p v-else class="note">등록된 ComfyUI가 없어요.</p>

          <form v-if="engineForm" class="b-form subform" @submit.prevent="submitEngine">
            <BWell v-model="engineForm.label" label="이름" :rows="1" placeholder="예: RTX 4090" />
            <BWell v-model="engineForm.url" label="주소" :rows="1" placeholder="http://127.0.0.1:8188" />
            <p v-if="engineError || state.error" class="b-err" role="alert">
              <BIcon name="alert" :size="16" />{{ engineError || state.error }}
            </p>
            <div class="b-row">
              <BPressButton variant="secondary" type="button" @click="cancelEngine">취소</BPressButton>
              <BPressButton
                variant="primary"
                type="submit"
                :loading="engineBusy"
                :disabled="!engineForm.label.trim() || !engineForm.url.trim()"
              >
                저장
              </BPressButton>
            </div>
          </form>
          <div v-else class="b-row add-row">
            <BPressButton variant="secondary" type="button" @click="startAddEngine">ComfyUI 추가</BPressButton>
          </div>
        </BTile>

        <BMetricTile v-for="t in tiles" :key="t.key" v-bind="t.metric" />

        <BTile :span="4" label="모델">
          <p v-if="state.storageError" class="note danger" role="alert">용량 정보를 불러오지 못했어요.</p>
          <p v-else-if="state.storage && !state.storage.disks.length" class="note">
            모델 폴더가 설정되지 않아 크기를 알 수 없어요. host에 <code>BITTEN_MODEL_DIRS</code>를 지정해 주세요.
          </p>
          <ul v-if="models.length" class="models">
            <li v-for="m in models" :key="m.id">
              <span class="name">{{ m.label }}</span>
              <span v-if="m.missing" class="miss">파일 {{ m.missing }}개 없음</span>
              <span class="size">{{ m.bytes ? bytes(m.bytes) : '—' }}</span>
            </li>
          </ul>
        </BTile>
      </template>

      <BTile :span="4" :label="state.offline ? '연결 끊김' : '다른 기기 연결'">
        <template v-if="state.offline">
          <div class="host-row">
            <span class="host-status danger">bitten host에 연결할 수 없어요</span>
            <BPressButton variant="secondary" :loading="retrying" @click="retry">다시 연결</BPressButton>
          </div>
          <p class="note">
            {{ state.offlineReason || '서버가 응답하지 않아요.' }} 로컬에서 데몬을 실행한 뒤 다시 연결해 주세요.
          </p>
        </template>

        <details class="host-fold" :open="state.offline || hosts.length > 1 || Boolean(hostForm)">
          <summary class="host-summary">
            <span>{{ state.offline ? '다른 기기(Host) 선택' : `현재 연결: ${hosts.find((h) => h.id === activeHostId)?.name ?? '현재 서버'}` }}</span>
          </summary>

          <ul class="list">
            <li v-for="h in hosts" :key="h.id" class="item-row">
              <BPressButton
                :variant="h.id === activeHostId ? 'primary' : 'secondary'"
                :aria-pressed="h.id === activeHostId"
                type="button"
                @click="chooseHost(h.id)"
              >
                {{ h.name }}
              </BPressButton>
              <span class="item-url">{{ h.url || currentOrigin }}</span>
              <div v-if="h.id !== 'default'" class="item-actions">
                <BPressButton variant="secondary" type="button" @click="startEditHost(h)">편집</BPressButton>
                <BPressButton variant="secondary" type="button" @click="deleteHost(h.id)">삭제</BPressButton>
              </div>
            </li>
          </ul>

          <form v-if="hostForm" class="b-form subform" @submit.prevent="submitHost">
            <BWell v-model="hostForm.name" label="기기 이름" :rows="1" placeholder="예: 집 데스크톱" />
            <BWell v-model="hostForm.url" label="주소" :rows="1" placeholder="http://100.x.x.x:7860" />
            <p v-if="hostError" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ hostError }}</p>
            <div class="b-row">
              <BPressButton variant="secondary" type="button" @click="cancelHost">취소</BPressButton>
              <BPressButton variant="primary" type="submit" :disabled="!hostForm.name.trim() || !hostForm.url.trim()">
                저장
              </BPressButton>
            </div>
          </form>
          <div v-else class="b-row add-row">
            <BPressButton variant="secondary" type="button" @click="startAddHost">기기 추가</BPressButton>
          </div>
        </details>
      </BTile>
    </BBentoGrid>
  </section>
</template>
<style scoped>
/* 설정은 폼: 넓은 화면에서도 라벨과 값이 멀어지지 않게 읽기 폭으로 묶는다. */
.view{max-width:720px;margin-inline:auto}
.seg{margin-top:8px}
.primary-pick{margin-top:8px}
.pick-label{display:block;font-size:var(--fs-footnote);color:var(--ink-muted)}
.host-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:8px}
.host-status{font-size:var(--fs-body);font-weight:600}
.host-status.danger{color:var(--danger)}
.host-fold{margin-top:10px}
.host-summary{cursor:pointer;font-size:var(--fs-footnote);color:var(--ink-muted);list-style:none}
.host-summary::-webkit-details-marker{display:none}
.note{margin:10px 0 0;color:var(--ink-muted);font-size:var(--fs-footnote);line-height:1.5}
.note.danger{color:var(--danger)}
.note code{font-size:var(--fs-caption)}
.list{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}
.item-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-height:var(--touch)}
.item-info{display:flex;flex-direction:column;gap:2px;flex:1;min-width:140px}
.item-name{font-size:var(--fs-body);font-weight:600}
.item-url{flex:1;min-width:120px;color:var(--ink-muted);font-size:var(--fs-footnote);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.item-fixed{color:var(--ink-muted);font-size:var(--fs-footnote);white-space:nowrap}
.item-actions{display:flex;gap:8px;margin-left:auto}
.subform{margin-top:12px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.add-row{margin-top:12px}
.models{list-style:none;margin:6px 0 0;padding:0}
.models li{display:flex;align-items:center;gap:8px;min-height:var(--touch);font-size:var(--fs-body)}
.name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.miss{color:var(--danger);font-size:var(--fs-footnote);white-space:nowrap}
.size{font-variant-numeric:tabular-nums;color:var(--ink-muted);white-space:nowrap}
</style>
