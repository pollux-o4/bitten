<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BPressButton, BWell, t } from '@bitten/ui';
import { ref, watch } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

const props = defineProps<{ asset: AssetDto }>();
const { state } = useBitten();
const open = ref(false);
const name = ref(props.asset.name ?? '');
const tagsText = ref((props.asset.tags ?? []).join(', '));
const saving = ref(false);

watch(
  () => props.asset,
  (a) => {
    name.value = a.name ?? '';
    tagsText.value = (a.tags ?? []).join(', ');
    open.value = false;
  },
);

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    const tags = tagsText.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const updated = await api.patch(props.asset.id, { name: name.value.trim(), tags });
    const idx = state.assets.findIndex((a) => a.id === updated.id);
    if (idx >= 0) state.assets[idx] = updated;
    open.value = false;
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <div class="info-edit">
    <div v-if="!open" class="summary">
      <span v-if="asset.name" class="name">{{ asset.name }}</span>
      <span v-for="tag in asset.tags ?? []" :key="tag" class="tag">#{{ tag }}</span>
      <BPressButton variant="on-glass" @click="open = true">{{ t('viewer.info.edit') }}</BPressButton>
    </div>
    <form v-else class="form" @submit.prevent="save">
      <BWell v-model="name" :rows="1" :label="t('viewer.info.name')" :placeholder="t('viewer.info.name')" class="field" />
      <BWell v-model="tagsText" :rows="1" :label="t('viewer.info.tags')" :placeholder="t('viewer.info.tags')" class="field" />
      <BPressButton variant="primary" type="submit" :loading="saving">{{ t('viewer.info.save') }}</BPressButton>
      <BPressButton variant="on-glass" type="button" @click="open = false">{{ t('common.action.cancel') }}</BPressButton>
    </form>
  </div>
</template>
<style scoped>
.info-edit{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px}
.summary,.form{display:flex;flex-wrap:wrap;align-items:center;gap:6px;width:100%}
.name{font-weight:600;font-size:var(--fs-footnote)}
.tag{font-size:var(--fs-footnote);color:var(--ink-muted)}
.form .field{flex:1 1 120px;min-width:0}
</style>
