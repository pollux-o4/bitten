<script setup lang="ts">
import { BError, BPressButton, BWell, t } from '@bitten/ui';
import { reactive, ref } from 'vue';
import { normalizeEngineUrl } from '../../lib/engine-prefs';

/** 이름 + 주소로 연결 하나를 넣거나 고치는 폼. 값 검사는 여기서 끝내고, 바른 값만 내보낸다. */
const props = defineProps<{
  name?: string | undefined;
  url?: string | undefined;
  title?: string;
  texts: {
    name: string;
    namePlaceholder: string;
    nameRequired: string;
    url: string;
    urlPlaceholder: string;
    urlInvalid: string;
  };
  submit: string;
  busy?: boolean;
  /** 진행 중에 보일 안내. */
  note?: string;
  /** 보낸 뒤 돌아온 실패. */
  error?: string | undefined;
}>();
const emit = defineEmits<{ submit: [value: { name: string; url: string }]; cancel: [] }>();
const form = reactive({ name: props.name ?? '', url: props.url ?? '' });
const invalid = ref('');
function send() {
  if (props.busy) return;
  const name = form.name.trim();
  const url = normalizeEngineUrl(form.url);
  invalid.value = !name ? props.texts.nameRequired : !url ? props.texts.urlInvalid : '';
  if (name && url) emit('submit', { name, url });
}
</script>
<template>
  <form class="b-form subform" :aria-busy="busy" @submit.prevent="send">
    <p v-if="title" class="form-title">{{ title }}</p>
    <label class="field">
      <span class="field-label" aria-hidden="true">{{ texts.name }}</span>
      <BWell v-model="form.name" :label="texts.name" :rows="1" :placeholder="texts.namePlaceholder" @enter="send" />
    </label>
    <label class="field">
      <span class="field-label" aria-hidden="true">{{ texts.url }}</span>
      <BWell v-model="form.url" :label="texts.url" :rows="1" :placeholder="texts.urlPlaceholder" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" @enter="send" />
    </label>
    <p v-if="busy && note" class="note" role="status">{{ note }}</p>
    <BError v-else-if="invalid || error" :text="invalid || error" />
    <div class="b-row">
      <BPressButton variant="secondary" type="button" :disabled="busy" @click="emit('cancel')">{{ t('common.action.cancel') }}</BPressButton>
      <BPressButton variant="primary" type="submit" :loading="busy" :disabled="busy || !form.name.trim() || !form.url.trim()">{{ submit }}</BPressButton>
    </div>
  </form>
</template>
<style scoped>
.subform{margin-top:12px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,transparent)}
.field{display:grid;gap:6px}
.field-label{font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
.form-title{margin:0;font-size:var(--fs-footnote);font-weight:600;color:var(--ink-muted)}
</style>
