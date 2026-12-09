<script setup lang="ts">
import type { EngineConfigDto } from '@bitten/contracts';
import { BBentoGrid, BIcon, BMetricTile, BPressButton, BSegmented, BTile, BWell, t } from '@bitten/ui';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { gpuName } from '../lib/format';
import { getActiveHostId, type HostProfile, loadHosts, normalizeHostUrl, saveHosts } from '../lib/hosts';
import { diskMetric, engineMetric } from '../lib/metrics';
import { type Outcome, useBitten } from '../lib/store';
import { loadTheme, saveTheme, switchTheme, type Theme } from '../lib/theme';
import BackupPanel from './BackupPanel.vue';
import ModelLibrary from './ModelLibrary.vue';
import SpaceBar from './SpaceBar.vue';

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
function loadAll() {
  if (state.offline) return;
  void loadStorage();
  void loadEngines();
}
/** 연결을 바꾸는 동작(재연결·host 전환) 뒤에는 늘 같은 순서: 진행 표시 → 동작 → 다시 읽기. */
async function reconnectWith(fn: () => Promise<unknown>) {
  retrying.value = true;
  try {
    await fn();
    loadAll();
  } finally {
    retrying.value = false;
  }
}
const retry = () => reconnectWith(reconnect);

const theme = ref<Theme>(loadTheme());
watch(theme, (t) => {
  saveTheme(t);
  switchTheme(t);
});
const themes = [
  { value: 'system' as const, label: t('settings.theme.system') },
  { value: 'light' as const, label: t('settings.theme.light') },
  { value: 'dark' as const, label: t('settings.theme.dark') },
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
  await reconnectWith(() => selectHost(id));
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
    hostError.value = t('settings.host.nameRequired');
    return;
  }
  if (!url) {
    hostError.value = t('settings.host.urlInvalid');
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
    await reconnectWith(() => selectHost(editingId));
  }
}
const confirmDelete = ref<{ kind: 'engine' | 'host'; id: string } | null>(null);
const isConfirming = (kind: 'engine' | 'host', id: string) =>
  confirmDelete.value?.kind === kind && confirmDelete.value?.id === id;

async function deleteHost(id: string) {
  if (id === 'default') return;
  confirmDelete.value = null;
  const wasActive = activeHostId.value === id;
  if (hostForm.value?.id === id) cancelHost();
  saveHosts(hosts.value.filter((h) => h.id !== id));
  hosts.value = loadHosts();
  activeHostId.value = getActiveHostId();
  if (wasActive) {
    await reconnectWith(() => selectHost(activeHostId.value));
  }
}

const engineForm = ref<{ id?: string; label: string; url: string } | null>(null);
/** HOST-004: 동작마다 진행·실패를 따로 둔다. 실패 문구는 host가 준 것을 그대로 보인다. */
type EngineAction = { kind: 'form' } | { kind: 'found'; url: string } | { kind: 'remove'; id: string };
const pending = ref<EngineAction | null>(null);
const formError = ref('');
const foundError = ref<{ url: string; text: string } | null>(null);
const removeError = ref<{ id: string; text: string } | null>(null);
const engineBusy = computed(() => pending.value !== null);
const isPending = (a: EngineAction) => JSON.stringify(pending.value) === JSON.stringify(a);

async function act<T>(action: EngineAction, fn: () => Promise<Outcome<T>>): Promise<Outcome<T> | undefined> {
  if (pending.value) return undefined;
  pending.value = action;
  try {
    return await fn();
  } finally {
    pending.value = null;
  }
}

function startAddEngine() {
  formError.value = '';
  engineForm.value = { label: '', url: '' };
}
function startEditEngine(e: EngineConfigDto) {
  formError.value = '';
  removeError.value = null;
  engineForm.value = { id: e.id, label: e.label, url: e.url };
}
function cancelEngine() {
  formError.value = '';
  engineForm.value = null;
}
async function submitEngine() {
  if (!engineForm.value) return;
  const label = engineForm.value.label.trim();
  const url = normalizeHostUrl(engineForm.value.url);
  if (!label) {
    formError.value = t('settings.engine.nameRequired');
    return;
  }
  if (!url) {
    formError.value = t('settings.engine.urlInvalid');
    return;
  }
  formError.value = '';
  const editingId = engineForm.value.id;
  const res = await act({ kind: 'form' }, () =>
    editingId ? patchEngine(editingId, { label, url }) : createEngine({ label, url }),
  );
  if (!res) return;
  if (res.ok) engineForm.value = null;
  else formError.value = res.error;
}
/** 한 줄 칸이라 Enter는 제출이다. 한글 조합 중의 Enter는 글자를 확정하는 키라 건너뛴다. */
function submitOnEnter(e: KeyboardEvent) {
  if (e.isComposing) return;
  e.preventDefault();
  void submitEngine();
}
function labelFromUrl(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}
/** HOST-004: 찾은 서버를 주소의 host:port 이름으로 등록한다(이름은 나중에 편집). */
async function connectFound(url: string) {
  foundError.value = null;
  const res = await act({ kind: 'found', url }, () => createEngine({ label: labelFromUrl(url), url }));
  if (res && !res.ok) foundError.value = { url, text: res.error };
}
async function deleteEngine(id: string) {
  confirmDelete.value = null;
  if (engineForm.value?.id === id) cancelEngine();
  removeError.value = null;
  const res = await act({ kind: 'remove', id }, () => removeEngine(id));
  if (res && !res.ok) removeError.value = { id, text: res.error };
}
const submitLabel = computed(() => {
  if (!isPending({ kind: 'form' }))
    return engineForm.value?.id ? t('settings.action.save') : t('settings.action.connect');
  return t('settings.engine.checking');
});

const STORAGE_POLL_MS = 30_000; // 디스크는 천천히 바뀐다
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  loadAll();
  timer = setInterval(() => {
    if (!state.offline) void loadStorage();
  }, STORAGE_POLL_MS);
});
onUnmounted(() => clearInterval(timer));
watch(
  () => state.offline,
  (offline) => {
    if (!offline) loadAll();
  },
);

/** 목록 점 색: health가 알려 준 상태(모르면 흐리게). */
function engineState(id: string): 'up' | 'down' | 'unknown' {
  const h = state.health?.engines.find((e) => e.id === id);
  return h ? (h.state === 'up' ? 'up' : 'down') : 'unknown';
}
const tiles = computed(() => [
  ...(state.health?.engines ?? []).map((e) => ({ key: `engine-${e.id}`, metric: engineMetric(e) })),
  ...(state.storage?.disks ?? []).map((d, i) => ({ key: `disk-${d.engine}-${i}`, metric: diskMetric(d) })),
]);
/** HOST-004: 엔진이 없을 때 안내하는 공식 설치 페이지. */
const COMFY_INSTALL_URL = 'https://www.comfy.org/download';
const engineChoices = computed(() => [
  { value: 'auto', label: t('settings.engine.auto') },
  ...(state.health?.engines ?? []).map((e) => ({ value: e.id, label: e.label })),
]);
const primaryEngine = computed({
  get: () => (engineChoices.value.some((o) => o.value === state.primaryEngine) ? state.primaryEngine : 'auto'),
  set: (v: string) => setPrimaryEngine(v),
});
</script>
<template>
  <section class="view">
    <header class="head"><h1>{{ t('settings.title.default') }}</h1></header>
    <BBentoGrid>
      <BTile :span="4" :label="t('settings.theme.label')">
        <BSegmented v-model="theme" :label="t('settings.theme.label')" :options="themes" class="seg" />
      </BTile>

      <template v-if="!state.offline">
        <BTile :span="4" label="ComfyUI">
          <div v-if="engineChoices.length > 2" class="primary-pick">
            <span class="pick-label">{{ t('settings.engine.primary') }}</span>
            <BSegmented v-model="primaryEngine" :label="t('settings.engine.primary')" :options="engineChoices" class="seg" />
          </div>
          <ul v-if="state.engines.length" class="list">
            <li v-for="e in state.engines" :key="e.id" class="engine">
              <div class="item-row">
                <span class="dot" :class="engineState(e.id)" aria-hidden="true" />
                <div class="item-info">
                  <span class="item-name">{{ e.label }}</span>
                  <span class="item-url">{{ e.url }}</span>
                </div>
                <span v-if="!e.managed" class="item-fixed">{{ t('settings.engine.managedByHost') }}</span>
                <div v-else class="item-actions">
                  <template v-if="isConfirming('engine', e.id)">
                    <BPressButton variant="secondary" type="button" :disabled="engineBusy" @click="confirmDelete = null">
                      {{ t('settings.action.cancel') }}
                    </BPressButton>
                    <BPressButton
                      variant="danger"
                      type="button"
                      :loading="isPending({ kind: 'remove', id: e.id })"
                      :disabled="engineBusy"
                      @click="deleteEngine(e.id)"
                    >
                      {{ t('settings.action.delete') }}
                    </BPressButton>
                  </template>
                  <template v-else>
                    <BPressButton variant="secondary" type="button" :disabled="engineBusy" @click="startEditEngine(e)">
                      {{ t('settings.action.edit') }}
                    </BPressButton>
                    <BPressButton
                      variant="secondary"
                      type="button"
                      :loading="isPending({ kind: 'remove', id: e.id })"
                      :disabled="engineBusy"
                      :aria-label="t('settings.engine.deleteAria', { label: e.label })"
                      @click="confirmDelete = { kind: 'engine', id: e.id }"
                    >
                      {{ t('settings.action.delete') }}
                    </BPressButton>
                  </template>
                </div>
              </div>
              <p v-if="removeError?.id === e.id" class="b-err inline-err" role="alert">
                <BIcon name="alert" :size="16" />{{ removeError.text }}
              </p>
            </li>
          </ul>
          <div v-else-if="!engineForm && state.discovered.length" class="first-connect">
            <p class="first-title">{{ t('settings.engine.foundTitle') }}</p>
            <p class="note lead">{{ t('settings.engine.foundNote') }}</p>
            <ul class="list">
              <li v-for="d in state.discovered" :key="d.url" class="found">
                <div class="item-row">
                  <span class="dot" :class="foundError?.url === d.url ? 'down' : 'up'" aria-hidden="true" />
                  <div class="item-info">
                    <span class="item-name">{{ d.device ? gpuName(d.device) : 'ComfyUI' }}</span>
                    <span class="item-url">{{ d.url }}</span>
                  </div>
                  <BPressButton
                    variant="primary"
                    type="button"
                    :loading="isPending({ kind: 'found', url: d.url })"
                    :disabled="engineBusy"
                    :aria-label="`${d.device ? gpuName(d.device) : 'ComfyUI'} ${foundError?.url === d.url ? t('settings.action.reconnect') : t('settings.action.connect')}`"
                    @click="connectFound(d.url)"
                  >
                    {{ foundError?.url === d.url ? t('settings.action.reconnect') : t('settings.action.connect') }}
                  </BPressButton>
                </div>
                <p v-if="foundError?.url === d.url" class="b-err inline-err" role="alert">
                  <BIcon name="alert" :size="16" />{{ foundError.text }}
                </p>
              </li>
            </ul>
          </div>
          <div v-else-if="!engineForm" class="first-connect">
            <p class="first-title">{{ t('settings.engine.emptyTitle') }}</p>
            <p class="note lead">{{ t('settings.engine.emptyNote') }}</p>
            <div class="b-row add-row">
              <BPressButton variant="secondary" type="button" :disabled="engineBusy" @click="loadAll">
                {{ t('settings.engine.findAgain') }}
              </BPressButton>
            </div>
          </div>

          <form v-if="engineForm" class="b-form subform" :aria-busy="isPending({ kind: 'form' })" @submit.prevent="submitEngine">
            <p class="form-title">{{ engineForm.id ? t('settings.engine.editTitle') : t('settings.engine.connectByUrl') }}</p>
            <label class="field">
              <span class="field-label" aria-hidden="true">{{ t('settings.engine.nameLabel') }}</span>
              <BWell v-model="engineForm.label" :label="t('settings.engine.nameLabel')" :rows="1" :placeholder="t('settings.engine.namePlaceholder')" @keydown.enter="submitOnEnter" />
            </label>
            <label class="field">
              <span class="field-label" aria-hidden="true">{{ t('settings.engine.urlLabel') }}</span>
              <BWell
                v-model="engineForm.url"
                :label="t('settings.engine.urlLabel')"
                :rows="1"
                placeholder="http://127.0.0.1:8188"
                inputmode="url"
                autocapitalize="off"
                autocomplete="off"
                spellcheck="false"
                @keydown.enter="submitOnEnter"
              />
            </label>
            <p v-if="formError" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ formError }}</p>
            <p v-else-if="isPending({ kind: 'form' })" class="note" role="status">{{ t('settings.engine.checkingNote') }}</p>
            <div class="b-row">
              <BPressButton variant="secondary" type="button" :disabled="engineBusy" @click="cancelEngine">{{ t('common.action.cancel') }}</BPressButton>
              <BPressButton
                variant="primary"
                type="submit"
                :loading="isPending({ kind: 'form' })"
                :disabled="engineBusy || !engineForm.label.trim() || !engineForm.url.trim()"
              >
                {{ submitLabel }}
              </BPressButton>
            </div>
          </form>
          <div v-else class="b-row add-row">
            <template v-if="state.engines.length">
              <BPressButton variant="secondary" type="button" @click="startAddEngine">{{ t('settings.engine.add') }}</BPressButton>
            </template>
            <template v-else>
              <BPressButton :variant="state.discovered.length ? 'secondary' : 'primary'" type="button" @click="startAddEngine">{{ t('settings.engine.connectByUrl') }}</BPressButton>
              <BPressButton variant="secondary" :href="COMFY_INSTALL_URL" target="_blank" rel="noopener">{{ t('settings.engine.firstTime') }}</BPressButton>
            </template>
          </div>
        </BTile>

        <BMetricTile v-for="t in tiles" :key="t.key" v-bind="t.metric" />

        <template v-if="state.engines.length">
          <SpaceBar />
          <BackupPanel />
          <ModelLibrary :storage="state.storage" :failed="!!state.storageError" :engines="state.engines" @retry="loadAll" />
        </template>
      </template>

      <BTile :span="4" :label="state.offline ? t('settings.host.offlineLabel') : t('settings.host.otherDeviceLabel')">
        <template v-if="state.offline">
          <div class="host-row">
            <span class="host-status danger">{{ t('settings.host.offlineStatus') }}</span>
            <BPressButton variant="secondary" :loading="retrying" @click="retry">{{ t('settings.action.reconnect') }}</BPressButton>
          </div>
          <p class="note">
            {{ t('settings.host.offlineHint', { reason: state.offlineReason || t('settings.host.noResponse') }) }}
          </p>
        </template>

        <details class="host-fold" :open="state.offline || hosts.length > 1 || Boolean(hostForm)">
          <summary class="host-summary">
            <BIcon name="chevron" :size="16" class="host-chevron" />
            <span>{{ state.offline ? t('settings.host.selectOther') : t('settings.host.currentConnection', { name: hosts.find((h) => h.id === activeHostId)?.name ?? t('settings.host.currentServer') }) }}</span>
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
                <template v-if="isConfirming('host', h.id)">
                  <BPressButton variant="secondary" type="button" @click="confirmDelete = null">{{ t('settings.action.cancel') }}</BPressButton>
                  <BPressButton variant="danger" type="button" @click="deleteHost(h.id)">{{ t('settings.action.delete') }}</BPressButton>
                </template>
                <template v-else>
                  <BPressButton variant="secondary" type="button" @click="startEditHost(h)">{{ t('settings.action.edit') }}</BPressButton>
                  <BPressButton variant="secondary" type="button" @click="confirmDelete = { kind: 'host', id: h.id }">{{ t('settings.action.delete') }}</BPressButton>
                </template>
              </div>
            </li>
          </ul>

          <form v-if="hostForm" class="b-form subform" @submit.prevent="submitHost">
            <BWell v-model="hostForm.name" :label="t('settings.host.nameLabel')" :rows="1" :placeholder="t('settings.host.namePlaceholder')" />
            <BWell v-model="hostForm.url" :label="t('settings.host.urlLabel')" :rows="1" placeholder="http://100.x.x.x:7860" />
            <p v-if="hostError" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ hostError }}</p>
            <div class="b-row">
              <BPressButton variant="secondary" type="button" @click="cancelHost">{{ t('common.action.cancel') }}</BPressButton>
              <BPressButton variant="primary" type="submit" :disabled="!hostForm.name.trim() || !hostForm.url.trim()">
                {{ t('settings.action.save') }}
              </BPressButton>
            </div>
          </form>
          <div v-else class="b-row add-row">
            <BPressButton variant="secondary" type="button" @click="startAddHost">{{ t('settings.host.add') }}</BPressButton>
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
.host-summary{display:flex;align-items:center;gap:6px;min-height:var(--touch);cursor:pointer;font-size:var(--fs-footnote);color:var(--ink-muted);list-style:none}
.host-summary::-webkit-details-marker{display:none}
.host-chevron{transition:transform var(--dur-fast) var(--ease-out)}
.host-fold[open] .host-chevron{transform:rotate(90deg)}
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
.first-connect{display:grid;gap:4px}
.first-title{margin:0;font-size:var(--fs-body);font-weight:600}
.lead{margin-top:2px}
.field{display:grid;gap:6px}
.field-label{font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.form-title{margin:0;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.engine,.found{display:grid;gap:6px;container-type:inline-size}
/* 좁은 칸에서 동작 버튼이 줄을 넘기면 오른쪽에 떠 있지 않고 이름 글줄(점 다음)에 맞춰 내려온다. */
@container (max-width:340px){.engine .item-actions,.found .item-row>:last-child{margin-left:18px;flex-basis:100%}}
.inline-err{margin:0 0 4px 18px}
.dot{width:8px;height:8px;flex:none;border-radius:50%;background:color-mix(in srgb,var(--ink) 25%,transparent)}
.dot.up{background:var(--success);box-shadow:0 0 0 3px color-mix(in srgb,var(--success) 18%,transparent)}
.dot.down{background:var(--danger);box-shadow:0 0 0 3px color-mix(in srgb,var(--danger) 18%,transparent)}
</style>
