<script setup lang="ts">
import { BPressButton, BSegmented, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { gpuName } from '../../lib/format';
import { type Outcome, useBitten } from '../../lib/store';
import ConnectionForm from './ConnectionForm.vue';
import ConnectionRow from './ConnectionRow.vue';
import RowActions from './RowActions.vue';

/** HOST-004: ComfyUI 연결 목록 · 첫 연결 · 추가와 편집. */
const emit = defineEmits<{ reload: [] }>();
const { state, createEngine, patchEngine, removeEngine, setPrimaryEngine } = useBitten();

/** 동작은 한 번에 하나. 진행과 실패를 동작 자리(폼 · 찾은 주소 · 지우는 줄)의 열쇠로 구분하고, 실패 문구는 host가 준 것을 그대로 보인다. */
const FORM = 'form';
const pending = ref('');
const failure = ref<{ at: string; text: string }>();
const busy = computed(() => pending.value !== '');
const errorAt = (at: string) => (failure.value?.at === at ? failure.value.text : undefined);
async function act(at: string, fn: () => Promise<Outcome<unknown>>): Promise<boolean> {
  if (busy.value) return false;
  pending.value = at;
  failure.value = undefined;
  try {
    const res = await fn();
    if (!res.ok) failure.value = { at, text: res.error };
    return res.ok;
  } finally {
    pending.value = '';
  }
}

const form = ref<{ id?: string; label: string; url: string }>();
function open(value: { id?: string; label: string; url: string } = { label: '', url: '' }) {
  failure.value = undefined;
  form.value = { ...value };
}
async function submit({ name: label, url }: { name: string; url: string }) {
  const id = form.value?.id;
  if (await act(FORM, () => (id ? patchEngine(id, { label, url }) : createEngine({ label, url }))))
    form.value = undefined;
}
function hostOf(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}
/** 찾은 서버는 주소의 host:port 이름으로 등록한다(이름은 나중에 편집). */
const connectFound = (url: string) => act(url, () => createEngine({ label: hostOf(url), url }));
function remove(id: string) {
  if (form.value?.id === id) form.value = undefined;
  void act(id, () => removeEngine(id));
}

const found = computed(() =>
  state.discovered.map((d) => {
    const error = errorAt(d.url);
    const name = d.device ? gpuName(d.device) : 'ComfyUI';
    return { url: d.url, name, error, action: error ? t('settings.action.reconnect') : t('settings.action.connect') };
  }),
);
/** 목록 점 색: health가 알려 준 상태(모르면 흐리게). */
function engineState(id: string): 'up' | 'down' | 'unknown' {
  const h = state.health?.engines.find((e) => e.id === id);
  return h ? (h.state === 'up' ? 'up' : 'down') : 'unknown';
}
const choices = computed(() => [
  { value: 'auto', label: t('settings.engine.auto') },
  ...(state.health?.engines ?? []).map((e) => ({ value: e.id, label: e.label })),
]);
const primary = computed({
  get: () => (choices.value.some((o) => o.value === state.primaryEngine) ? state.primaryEngine : 'auto'),
  set: (v: string) => setPrimaryEngine(v),
});
const texts = {
  name: t('settings.engine.nameLabel'),
  namePlaceholder: t('settings.engine.namePlaceholder'),
  nameRequired: t('settings.engine.nameRequired'),
  url: t('settings.engine.urlLabel'),
  urlPlaceholder: 'http://127.0.0.1:8188',
  urlInvalid: t('settings.engine.urlInvalid'),
};
/** 엔진이 없을 때 안내하는 공식 설치 페이지. */
const COMFY_INSTALL_URL = 'https://www.comfy.org/download';
</script>
<template>
  <BTile :span="4" label="ComfyUI">
    <div v-if="choices.length > 2" class="primary-pick">
      <span class="pick-label">{{ t('settings.engine.primary') }}</span>
      <BSegmented v-model="primary" :label="t('settings.engine.primary')" :options="choices" class="seg" />
    </div>
    <ul v-if="state.engines.length" class="list">
      <ConnectionRow v-for="e in state.engines" :key="e.id" class="engine" :name="e.label" :url="e.url" :state="engineState(e.id)" :error="errorAt(e.id)">
        <span v-if="!e.managed" class="item-fixed" data-passive>{{ t('settings.engine.managedByHost') }}</span>
        <RowActions v-else :busy="busy" :removing="pending === e.id" :remove-label="t('settings.engine.deleteAria', { label: e.label })" @edit="open(e)" @remove="remove(e.id)" />
      </ConnectionRow>
    </ul>
    <div v-else-if="!form && found.length" class="first-connect">
      <p class="first-title">{{ t('settings.engine.foundTitle') }}</p>
      <p class="note lead">{{ t('settings.engine.foundNote') }}</p>
      <ul class="list">
        <ConnectionRow v-for="d in found" :key="d.url" class="found" :name="d.name" :url="d.url" :state="d.error ? 'down' : 'up'" :error="d.error">
          <BPressButton variant="primary" type="button" :loading="pending === d.url" :disabled="busy" :aria-label="`${d.name} ${d.action}`" @click="connectFound(d.url)">{{ d.action }}</BPressButton>
        </ConnectionRow>
      </ul>
    </div>
    <div v-else-if="!form" class="first-connect">
      <p class="first-title">{{ t('settings.engine.emptyTitle') }}</p>
      <p class="note lead">{{ t('settings.engine.emptyNote') }}</p>
      <div class="b-row add-row">
        <BPressButton variant="secondary" type="button" :disabled="busy" @click="emit('reload')">{{ t('settings.engine.findAgain') }}</BPressButton>
      </div>
    </div>

    <ConnectionForm
      v-if="form"
      :key="form.id ?? 'new'"
      :name="form.label"
      :url="form.url"
      :texts="texts"
      :title="form.id ? t('settings.engine.editTitle') : t('settings.engine.connectByUrl')"
      :submit="pending === FORM ? t('settings.engine.checking') : form.id ? t('settings.action.save') : t('settings.action.connect')"
      :busy="busy"
      :note="t('settings.engine.checkingNote')"
      :error="errorAt(FORM)"
      @submit="submit"
      @cancel="form = undefined"
    />
    <div v-else class="b-row add-row">
      <BPressButton v-if="state.engines.length" variant="secondary" type="button" @click="open()">{{ t('settings.engine.add') }}</BPressButton>
      <template v-else>
        <BPressButton :variant="found.length ? 'secondary' : 'primary'" type="button" @click="open()">{{ t('settings.engine.connectByUrl') }}</BPressButton>
        <BPressButton variant="secondary" :href="COMFY_INSTALL_URL" target="_blank" rel="noopener">{{ t('settings.engine.firstTime') }}</BPressButton>
      </template>
    </div>
  </BTile>
</template>
<style scoped>
.seg{margin-top:8px}
.primary-pick{margin-top:8px}
.pick-label{display:block;font-size:var(--fs-footnote);color:var(--ink-muted)}
.list{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:0}
.item-fixed{color:var(--ink-muted);font-size:var(--fs-footnote);white-space:nowrap}
.add-row{margin-top:12px}
.first-connect{display:grid;gap:4px}
.first-title{margin:0;font-size:var(--fs-body);font-weight:600}
.lead{margin-top:2px}
</style>
