<script setup lang="ts">
import { type CreateEngineDto, type EngineRole, WORKER_CODE_PREFIX } from '@bitten/contracts';
import { BError, BPressButton, BSegmented, BWell, t } from '@bitten/ui';
import { computed, reactive, ref, watch } from 'vue';
import { draftRequest, type EngineDraft, emptyDraft, fillFromCode } from '../../lib/engine-draft';

/** HOST-004 · HOST-006: 엔진 하나를 넣거나 고치는 폼. 새로 넣을 때만 종류(내 엔진·Colab 일꾼)와 일꾼 코드·접속 키를 받는다. */
const props = defineProps<{
  name?: string | undefined;
  url?: string | undefined;
  /** 고치기: 이름·주소만(접속 키는 다시 보이지 않는다). */
  edit?: boolean;
  title?: string;
  submit: string;
  busy?: boolean;
  /** 진행 중 안내 · 보낸 뒤 돌아온 실패. */
  note?: string;
  error?: string | undefined;
  /** 처음부터 붙여 둔 일꾼 코드(스토리). */
  code?: string;
}>();
const emit = defineEmits<{ submit: [req: CreateEngineDto]; cancel: [] }>();

const draft = reactive<{ -readonly [K in keyof EngineDraft]: EngineDraft[K] }>(
  emptyDraft({ name: props.name ?? '', url: props.url ?? '', role: props.code ? 'worker' : 'main' }),
);
const code = ref(props.code ?? '');
const codeState = ref<'idle' | 'filled' | 'invalid'>('idle');
const invalid = ref('');
const worker = computed(() => !props.edit && draft.role === 'worker');
const roles = computed(() => [
  { value: 'main' as const, label: t('settings.engine.roleMain') },
  { value: 'worker' as const, label: t('settings.engine.roleWorker') },
]);

/** 읽은 코드는 칸에서 지운다(코드 안에 접속 키가 있다). 주소 칸에 붙여넣어도 같은 길. */
function fill(raw: string): boolean {
  const next = fillFromCode(draft, raw, t('settings.engine.workerName'));
  if (!next) return false;
  Object.assign(draft, next);
  codeState.value = 'filled';
  code.value = '';
  return true;
}
watch(
  code,
  (raw) => {
    invalid.value = '';
    if (raw.trim()) codeState.value = fill(raw) ? 'filled' : 'invalid';
    else if (codeState.value === 'invalid') codeState.value = 'idle';
  },
  { immediate: true },
);
watch(
  () => draft.url,
  (raw) => {
    if (!props.edit && raw.trim().startsWith(WORKER_CODE_PREFIX)) fill(raw);
  },
);
watch(
  () => draft.role,
  () => {
    invalid.value = '';
  },
);

const ready = computed(() => !!draft.name.trim() && !!draft.url.trim() && (!worker.value || !!draft.token.trim()));
function send() {
  if (props.busy) return;
  const res = draftRequest(props.edit ? { ...draft, role: 'main' } : draft);
  invalid.value = res.ok ? '' : t(res.problem);
  if (res.ok) emit('submit', res.req);
}
</script>
<template>
  <form class="b-form subform" :aria-busy="busy" @submit.prevent="send">
    <p v-if="title" class="form-title">{{ title }}</p>
    <div v-if="!edit" class="entry">
      <span class="b-label" aria-hidden="true">{{ t('settings.engine.roleLabel') }}</span>
      <BSegmented v-model="draft.role" :label="t('settings.engine.roleLabel')" :options="roles" even />
    </div>
    <label v-if="worker" class="entry">
      <span class="b-label" aria-hidden="true">{{ t('settings.engine.codeLabel') }}</span>
      <BWell v-model="code" :label="t('settings.engine.codeLabel')" :rows="1" :placeholder="t('settings.engine.codePlaceholder')" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="send" />
      <BError v-if="codeState === 'invalid'" :text="t('settings.engine.codeInvalid')" />
      <p v-else-if="codeState === 'filled'" class="b-meta">{{ t('settings.engine.codeFilled') }}</p>
      <p v-else class="b-meta">{{ t('settings.engine.workerTerms') }}</p>
    </label>
    <label class="entry">
      <span class="b-label" aria-hidden="true">{{ t('settings.engine.nameLabel') }}</span>
      <BWell v-model="draft.name" :label="t('settings.engine.nameLabel')" :rows="1" :placeholder="t('settings.engine.namePlaceholder')" @enter="send" />
    </label>
    <label class="entry">
      <span class="b-label" aria-hidden="true">{{ t('settings.engine.urlLabel') }}</span>
      <BWell v-model="draft.url" :label="t('settings.engine.urlLabel')" :rows="1" placeholder="http://127.0.0.1:8188" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="send" />
    </label>
    <label v-if="worker" class="entry">
      <span class="b-label" aria-hidden="true">{{ t('settings.engine.tokenLabel') }}</span>
      <BWell v-model="draft.token" :label="t('settings.engine.tokenLabel')" :rows="1" secret :placeholder="t('settings.engine.tokenPlaceholder')" @enter="send" />
    </label>
    <p v-if="busy && note" class="b-meta">{{ note }}</p>
    <BError v-else-if="invalid || error" :text="invalid || error" />
    <div class="b-row">
      <BPressButton variant="secondary" type="button" :disabled="busy" @click="emit('cancel')">{{ t('common.action.cancel') }}</BPressButton>
      <BPressButton variant="primary" type="submit" :loading="busy" :disabled="busy || !ready">{{ submit }}</BPressButton>
    </div>
  </form>
</template>
<style scoped>
.subform{margin-top:12px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.entry{display:grid;gap:6px}
.form-title{margin:0;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
</style>
