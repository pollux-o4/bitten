<script setup lang="ts">
import { type AssistLinkDto, normalizeLlmUrl } from '@bitten/contracts';
import { BCombo, BError, BPressButton, BWell, t } from '@bitten/ui';
import { computed, onMounted, reactive, ref } from 'vue';
import { useAssist } from '../../lib/assist';
import { modelChoice, showKeyField } from '../../lib/assist-form';

/**
 * ASSIST-003: 연결 하나의 추가·고치기 폼(주소 → 이름 → 키 → 확인 → 모델).
 * 확인으로 모델 목록을 받고 저장한다(host가 저장 전에 다시 확인). 고를 모델이 여럿이면 폼을 남겨 고르게 한다.
 * 고치기는 저장된 모델을 바로 보이고, 저장된 키로 목록을 받아 둔다.
 */
const props = defineProps<{ link?: AssistLinkDto | undefined; cancelable: boolean }>();
const emit = defineEmits<{ done: []; cancel: []; busy: [boolean] }>();
const { probe, links } = useAssist();

const form = reactive({
  name: props.link?.name ?? '',
  url: props.link?.url ?? '',
  key: '',
  model: props.link?.model ?? '',
});
const savedId = ref(props.link?.id);
const models = ref(modelChoice(form.model).options);
const picking = ref(false);
const busy = ref(false);
const error = ref('');
const keyOpen = ref(false);
const keyField = computed(() =>
  showKeyField({ keyOpened: keyOpen.value, hasKey: Boolean(props.link?.keyHint), keyDraft: form.key }),
);

async function work(job: () => Promise<void>) {
  busy.value = true;
  emit('busy', true);
  error.value = '';
  try {
    await job();
  } catch (err) {
    error.value = (err as Error).message || t('assist.error.unreachable');
  } finally {
    busy.value = false;
    emit('busy', false);
  }
}

const submit = () =>
  work(async () => {
    const url = normalizeLlmUrl(form.url); // 'localhost:11434'도 받는다
    if (!url) throw new Error(t('settings.assist.urlInvalid'));
    form.url = url;
    const key = form.key.trim() || undefined;
    const choice = modelChoice(form.model, (await probe({ url, key, linkId: savedId.value })).models);
    form.model = choice.model;
    const fields = { name: form.name, url, ...(key ? { key } : {}) };
    savedId.value = savedId.value
      ? (await links.update(savedId.value, { ...fields, model: form.model || null })).id
      : (await links.create({ ...fields, model: form.model || undefined })).id;
    form.key = '';
    models.value = choice.options;
    if (props.link || !choice.options) emit('done');
    else picking.value = true;
  });
const pickModel = (model: string) =>
  work(async () => {
    form.model = model;
    if (savedId.value) await links.update(savedId.value, { model });
  });
onMounted(async () => {
  if (!props.link) return;
  const found = await probe({ url: props.link.url, linkId: props.link.id }).then(
    (r) => r.models,
    () => undefined,
  );
  if (found?.includes(form.model) || (!form.model && found)) models.value = modelChoice(form.model, found).options;
});
</script>
<template>
  <form class="b-form subform" :aria-busy="busy" @submit.prevent="submit">
    <label class="group">
      <span class="field-label" aria-hidden="true">{{ t('settings.assist.urlLabel') }}</span>
      <BWell v-model="form.url" :label="t('settings.assist.urlLabel')" :rows="1" placeholder="http://localhost:11434" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="submit" />
      <span class="hint">{{ t('settings.assist.urlHint') }}</span>
    </label>
    <label class="group">
      <span class="field-label" aria-hidden="true">{{ t('settings.assist.nameLabel') }}</span>
      <BWell v-model="form.name" :label="t('settings.assist.nameLabel')" :rows="1" :placeholder="t('settings.assist.namePlaceholder')" @enter="submit" />
    </label>
    <label v-if="keyField" class="group reveal">
      <span class="field-label" aria-hidden="true">{{ t('settings.assist.keyLabel') }}</span>
      <BWell v-model="form.key" :label="t('settings.assist.keyLabel')" :rows="1" :placeholder="link?.keyHint ?? 'sk-…'" secret @enter="submit" />
      <span v-if="link?.keyHint" class="hint">{{ t('settings.assist.keySaved') }}</span>
    </label>
    <BPressButton v-else variant="plain" type="button" class="add-key" @click="keyOpen = true">+ {{ t('settings.assist.keyAdd') }}</BPressButton>
    <div v-if="models" class="group reveal">
      <span class="field-label" aria-hidden="true">{{ t('settings.assist.modelLabel') }}</span>
      <BCombo :model-value="form.model" :label="t('settings.assist.modelLabel')" :options="models" @update:model-value="pickModel" />
    </div>
    <BError :text="error" />
    <div class="b-row">
      <BPressButton :variant="picking ? 'secondary' : 'primary'" type="submit" :loading="busy">{{ link ? t('settings.assist.save') : t('settings.assist.check') }}</BPressButton>
      <BPressButton v-if="picking" variant="primary" type="button" @click="emit('done')">{{ t('settings.assist.done') }}</BPressButton>
      <BPressButton v-else-if="cancelable" variant="plain" type="button" @click="emit('cancel')">{{ t('settings.assist.cancel') }}</BPressButton>
    </div>
  </form>
</template>
<style scoped>
/* 문법: 주소 → 이름 → 키 → 모델 → 확인. 폼 안 간격 16 · 라벨과 칸 6 · 칸 안에 칸 없음. */
.subform{margin-top:12px;display:grid;gap:16px}
.group{display:grid;gap:6px}
.field-label{font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.hint{display:block;margin:0 4px;font-size:var(--fs-caption);color:var(--ink-muted)}
.add-key{justify-self:start;margin:-8px 0 -4px;padding-inline:4px;color:var(--tint-ink);font-size:var(--fs-footnote)}
.reveal{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-fade) var(--ease-out)}
@starting-style{.reveal{opacity:0;transform:translateY(6px)}}
@media (prefers-reduced-motion:reduce){@starting-style{.reveal{transform:none}}}
</style>
