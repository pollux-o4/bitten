<script setup lang="ts">
import { normalizeLlmUrl } from '@bitten/contracts';
import {
  BActionRow,
  BChip,
  BCombo,
  BDisclosure,
  BError,
  BLinkState,
  BPressButton,
  BTile,
  BToggle,
  BWell,
  type LinkPhase,
  t,
} from '@bitten/ui';
import { computed, onMounted, reactive, ref } from 'vue';
import { useAssist } from '../../lib/assist';
import { assistFormView } from '../../lib/assist-form';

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

async function check() {
  error.value = '';
  const url = normalizeLlmUrl(form.url); // 'localhost:11434'도 받는다
  if (!url) {
    error.value = t('settings.assist.urlInvalid');
    return;
  }
  busy.value = true;
  try {
    form.url = url;
    const key = form.key.trim();
    const found = (await probe(key ? { url, key } : { url })).models;
    models.value = found;
    const model = found.includes(form.model) ? form.model : (found[0] ?? '');
    form.model = model;
    await patch({ url, model: model || null, ...(key ? { key } : {}) });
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
const note = computed(() => {
  const model = s.value?.model || t('settings.assist.anyModel');
  switch (phase.value) {
    case 'checking':
      return t('settings.assist.linkChecking');
    case 'error':
      return t('settings.assist.linkError');
    case 'live':
      return t('settings.assist.onNote', { model });
    case 'ok':
      return `${t('settings.assist.linkOk')} · ${model}`;
    default:
      return t('settings.assist.offNote');
  }
});
/** 무엇을 보일지는 assistFormView(ASSIST-001)가 정한다. */
const keyOpen = ref(false);
const view = computed(() =>
  assistFormView({
    keyOpened: keyOpen.value,
    hasKey: Boolean(s.value?.hasKey),
    keyDraft: form.key,
    canToggle: canToggle.value,
    on: on.value,
  }),
);
const phase = computed<LinkPhase>(() => {
  if (busy.value && !s.value?.enabled) return 'checking';
  if (error.value) return 'error';
  if (on.value) return 'live';
  return s.value?.url ? 'ok' : 'idle';
});
const linkDetail = computed(() =>
  phase.value === 'ok' || phase.value === 'live' ? (s.value?.model ?? undefined) : undefined,
);
async function forget() {
  await patch({ url: null, key: null, model: null, enabled: false });
  verified.value = false;
  startEdit(true);
}
</script>
<template>
  <BTile v-if="s" :span="4">
    <div class="head">
      <BLinkState :phase="phase" />
      <BActionRow class="row" :title="t('settings.assist.title')" :note="note">
        <Transition name="pop">
          <BToggle v-if="view.toggle" v-model="on" :label="t('settings.assist.toggle')" :disabled="!canToggle" />
        </Transition>
      </BActionRow>
    </div>

    <BDisclosure :open="showForm" class="fold" :title="s.url ?? t('settings.assist.connect')" @update:open="startEdit">
      <form class="b-form subform" :aria-busy="busy" @submit.prevent="check">
        <label class="group">
          <span class="field-label" aria-hidden="true">{{ t('settings.assist.urlLabel') }}</span>
          <BWell v-model="form.url" :label="t('settings.assist.urlLabel')" :rows="1" placeholder="http://localhost:11434" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="check" />
          <span class="hint">{{ t('settings.assist.urlHint') }}</span>
        </label>

        <label v-if="view.keyField" class="group reveal">
          <span class="field-label" aria-hidden="true">{{ t('settings.assist.keyLabel') }}</span>
          <BWell v-model="form.key" :label="t('settings.assist.keyLabel')" :rows="1" :placeholder="s.hasKey ? t('settings.assist.keySaved') : 'sk-…'" secret @enter="check" />
        </label>
        <BPressButton v-else variant="plain" type="button" class="add-key" @click="keyOpen = true">+ {{ t('settings.assist.keyAdd') }}</BPressButton>
        <div v-if="models?.length" class="group">
          <span class="field-label" aria-hidden="true">{{ t('settings.assist.modelLabel') }}</span>
          <BCombo :model-value="form.model" :label="t('settings.assist.modelLabel')" :options="models" @update:model-value="pickModel" />
        </div>
        <p v-if="verified && models" class="ok reveal" role="status">{{ t('settings.assist.checked', { count: models.length }) }}</p>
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
/* 문법: 머리 행 → 선 → 폼(주소 → 키 → 확인). 폼 안 간격 16 · 라벨과 칸 6 · 칸 안에 칸 없음. */
.head{display:flex;align-items:center;gap:14px}
.row{flex:1;min-width:0}
.fold{margin:16px -4px 0;padding-top:4px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.subform{margin-top:12px;display:grid;gap:16px}
.group{display:grid;gap:6px}
.field-label{font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.hint{display:block;margin:0 4px;font-size:var(--fs-caption);color:var(--ink-muted)}
.add-key{justify-self:start;margin:-8px 0 -4px;padding-inline:4px;color:var(--tint-ink);font-size:var(--fs-footnote)}
.ok{margin:0;font-size:var(--fs-footnote);color:var(--success);font-weight:600}
/* 새로 드러나는 칸: 아래에서 6px 떠오르며 나타남(드물게 보는 전환 → 짧은 ease-out). */
.reveal{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-fade) var(--ease-out)}
@starting-style{.reveal{opacity:0;transform:translateY(6px)}}
/* 스위치는 연결이 확인된 순간 생긴다: 작게 시작해 제자리로(scale 0에서 시작하지 않음). */
.pop-enter-active{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-fade) var(--ease-out)}
.pop-enter-from{opacity:0;transform:scale(.9)}
@media (prefers-reduced-motion:reduce){@starting-style{.reveal{transform:none}}.pop-enter-from{transform:none}}
</style>
