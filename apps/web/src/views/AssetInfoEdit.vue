<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BPressButton, BWell, t } from '@bitten/ui';
import { onMounted, ref } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

/** 뷰어 더보기에서 열리는 이름·태그 고치기 칸. 저장·취소하면 done(뷰어가 다른 사진으로 넘기면 칸 자체가 사라진다) */
const props = defineProps<{ asset: AssetDto }>();
const emit = defineEmits<{ done: [] }>();
const { state } = useBitten();
const form = ref<HTMLFormElement>();
onMounted(() => form.value?.querySelector<HTMLElement>('textarea,input')?.focus());
const name = ref(props.asset.name ?? '');
const tagText = (a: AssetDto) => (a.tags ?? []).map((x) => x.replace(/^#+/, '')).join(', ');
const tagsText = ref(tagText(props.asset));
const saving = ref(false);

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    const tags = tagsText.value
      .split(',')
      .map((s) => s.trim().replace(/^#+/, ''))
      .filter(Boolean);
    const updated = await api.patch(props.asset.id, { name: name.value.trim(), tags });
    const idx = state.assets.findIndex((a) => a.id === updated.id);
    if (idx >= 0) state.assets[idx] = updated;
    emit('done');
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <form ref="form" class="form" @submit.prevent="save" @keydown.esc.stop="emit('done')">
    <BWell v-model="name" :rows="1" :label="t('viewer.info.name')" :placeholder="t('viewer.info.name')" class="field" />
    <BWell v-model="tagsText" :rows="1" :label="t('viewer.info.tags')" :placeholder="t('viewer.info.tags')" class="field" />
    <BPressButton variant="primary" type="submit" :loading="saving">{{ t('viewer.info.save') }}</BPressButton>
    <BPressButton variant="on-glass" type="button" @click="emit('done')">{{ t('common.action.cancel') }}</BPressButton>
  </form>
</template>
<style scoped>
.form{display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%;transition:opacity var(--dur-fade) var(--ease-out)}
@starting-style{.form{opacity:0}}
.form .field{flex:1 1 120px;min-width:0}
</style>
