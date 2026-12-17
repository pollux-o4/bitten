<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BIcon, BPressButton, BWell, t } from '@bitten/ui';
import { ref, watch } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';

const props = defineProps<{ asset: AssetDto }>();
const { state } = useBitten();
const open = ref(false);
const name = ref(props.asset.name ?? '');
const tagsText = ref((props.asset.tags ?? []).join(', '));
const saving = ref(false);

// 다른 사진으로 넘어갈 때만 닫는다. 목록 새로고침은 같은 사진도 새 객체로 바꾸므로 객체가 아닌 id를 본다
// (객체를 보면 고치기 칸이 열리자마자 닫혀 시트가 흔들렸다).
watch(
  () => props.asset.id,
  () => {
    name.value = props.asset.name ?? '';
    tagsText.value = (props.asset.tags ?? []).join(', ');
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
      <!-- 보조 동작: 정보 옆 작은 연필(제자리 편집). 주 동작보다 앞서 크게 보이지 않게. -->
      <BPressButton variant="on-glass" shape="round" :label="t('viewer.info.edit')" class="pen" @click="open = true"><BIcon name="edit" :size="16" /></BPressButton>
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
/* 고치는 중에는 제목 줄 전체 폭을 쓴다. */
.info-edit:has(.form){flex-basis:100%}
.summary,.form{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:6px}
.form{width:100%}
.name{font-weight:600;font-size:var(--fs-footnote)}
.tag{font-size:var(--fs-footnote);color:var(--ink-muted)}
.form .field{flex:1 1 120px;min-width:0}
</style>
