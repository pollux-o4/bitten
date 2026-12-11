<script setup lang="ts">
import { BActionRow, BCombo, BDisclosure, BError, BPressButton, BTile, BToggle, BWell, t } from '@bitten/ui';
import { computed, onMounted, reactive, ref } from 'vue';
import { useAssist } from '../../lib/assist';

/**
 * ASSIST-001: AI 도우미 켜기. 주소를 넣고 '연결 확인'이 성공해야 스위치가 살아난다(기본 꺼짐).
 * 확인에 성공한 주소·키·모델은 바로 저장하고, 켜기는 사용자가 스위치로 한다.
 */
const { state, load, patch, probe } = useAssist();
onMounted(load);

const s = computed(() => state.settings);
const form = reactive({ url: '', key: '', model: '' });
const models = ref<string[]>();
const busy = ref(false);
const error = ref('');
const verified = ref(false);
const editing = ref<boolean>();
const showForm = computed({
  get: () => editing.value ?? !s.value?.url,
  set: (v: boolean) => (editing.value = v),
});

function startEdit(open: boolean) {
  if (open) {
    Object.assign(form, { url: s.value?.url ?? '', key: '', model: s.value?.model ?? '' });
    models.value = undefined;
    error.value = '';
  }
  showForm.value = open;
}
const validUrl = (raw: string) => /^https?:\/\/[^\s/]+/i.test(raw.trim());

async function check() {
  error.value = '';
  // 'localhost:11434'처럼 쓰면 http://를 붙여 준다
  const raw = form.url.trim().replace(/\/+$/, '');
  const url = raw && !/^[a-z]+:\/\//i.test(raw) ? `http://${raw}` : raw;
  form.url = url;
  if (!validUrl(url)) {
    error.value = t('settings.assist.urlInvalid');
    return;
  }
  busy.value = true;
  try {
    const found = (await probe(url, form.key.trim() || undefined)).models;
    models.value = found;
    const model = found.includes(form.model) ? form.model : (found[0] ?? '');
    form.model = model;
    await patch({ url, model: model || null, ...(form.key.trim() ? { key: form.key.trim() } : {}) });
    verified.value = true;
    form.key = '';
  } catch (err) {
    error.value = (err as Error).message || t('assist.error.unreachable');
  } finally {
    busy.value = false;
  }
}
async function pickModel(model: string) {
  form.model = model;
  await patch({ model }).catch((err: Error) => (error.value = err.message));
}

const on = computed({
  get: () => Boolean(s.value?.enabled),
  set: (next: boolean) => {
    busy.value = true;
    error.value = '';
    patch({ enabled: next })
      .catch((err: Error) => (error.value = err.message))
      .finally(() => (busy.value = false));
  },
});
/** 켜 둔 상태이거나, 저장된 주소를 이번에 확인했을 때만 스위치를 만질 수 있다. */
const canToggle = computed(() => Boolean(s.value?.url) && (on.value || verified.value) && !busy.value);
const note = computed(() =>
  on.value
    ? t('settings.assist.onNote', { model: s.value?.model || t('settings.assist.anyModel') })
    : t('settings.assist.offNote'),
);
async function forget() {
  await patch({ url: null, key: null, model: null, enabled: false });
  verified.value = false;
  startEdit(true);
}
</script>
<template>
  <BTile v-if="s" :span="4" :label="t('settings.assist.label')">
    <BActionRow :title="t('settings.assist.title')" :note="note">
      <BToggle v-model="on" :label="t('settings.assist.toggle')" :disabled="!canToggle" />
    </BActionRow>

    <BDisclosure :open="showForm" class="fold" :title="s.url ?? t('settings.assist.connect')" @update:open="startEdit">
      <form class="b-form subform" :aria-busy="busy" @submit.prevent="check">
        <label class="field">
          <span class="field-label" aria-hidden="true">{{ t('settings.assist.urlLabel') }}</span>
          <BWell v-model="form.url" :label="t('settings.assist.urlLabel')" :rows="1" placeholder="http://localhost:11434" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="check" />
          <span class="hint">{{ t('settings.assist.urlHint') }}</span>
        </label>
        <label class="field">
          <span class="field-label" aria-hidden="true">{{ t('settings.assist.keyLabel') }}</span>
          <BWell v-model="form.key" :label="t('settings.assist.keyLabel')" :rows="1" :placeholder="s.hasKey ? t('settings.assist.keySaved') : 'sk-…'" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="check" />
        </label>
        <div v-if="models?.length" class="field">
          <span class="field-label" aria-hidden="true">{{ t('settings.assist.modelLabel') }}</span>
          <BCombo :model-value="form.model" :label="t('settings.assist.modelLabel')" :options="models" @update:model-value="pickModel" />
        </div>
        <p v-if="verified && models" class="ok" role="status">{{ t('settings.assist.checked', { count: models.length }) }}</p>
        <BError :text="error" />
        <div class="b-row">
          <BPressButton :variant="verified ? 'secondary' : 'primary'" type="submit" :loading="busy">{{ t('settings.assist.check') }}</BPressButton>
          <BPressButton v-if="s.url" variant="plain" type="button" @click="forget">{{ t('settings.assist.forget') }}</BPressButton>
        </div>
      </form>
    </BDisclosure>
  </BTile>
</template>
<style scoped>
.fold{margin:10px -4px 0}
.field{display:grid;gap:6px}
.field-label{font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.subform{margin-top:12px}
.hint{display:block;margin:6px 4px 0;font-size:var(--fs-caption);color:var(--ink-muted)}
.ok{margin:0;font-size:var(--fs-footnote);color:var(--success);font-weight:600}
</style>
