<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BIcon, BPressButton, t } from '@bitten/ui';
import { computed } from 'vue';
import { ACTIONS_AT, type AssetActionId, assetAction } from '../lib/asset-actions';
import { useOwnerAssist } from '../lib/assist-owner';
import { useGallery } from '../lib/gallery-port';
import { canShareFiles } from '../lib/share';

/** GAL-001 5 ADR-0022 */
const props = defineProps<{ photo: AssetDto; move: (id: AssetActionId) => Promise<void> }>();
const emit = defineEmits<{ close: [] }>();
const g = useGallery();
/** ASSIST-002 */
const assist = useOwnerAssist();
const askable = computed(() => assist.enabled.value && props.photo.location === 'library');
function askAbout() {
  assist.attachAsset(props.photo.id);
  assist.state.open = true;
  emit('close');
}
const TOOLS = computed(() =>
  ACTIONS_AT[props.photo.location === 'vault' ? 'vault' : 'assets']
    .filter((id) => id !== 'trash')
    .map((id) => ({ id, ...assetAction(id) })),
);
/** 공유 시트가 있는 기기만 공유 버튼(없으면 내려받기와 같은 일이라 숨긴다). */
const shareable = canShareFiles();
</script>
<template>
  <BPressButton v-if="shareable" variant="on-glass" shape="round" :label="t('asset.action.share')" @click="g.share?.([photo.id])"><BIcon name="share" /></BPressButton>
  <BPressButton v-if="askable" variant="on-glass" shape="round" :label="t('assist.image.ask')" @click="askAbout"><BIcon name="sparkles" /></BPressButton>
  <BPressButton v-for="tool in TOOLS" :key="tool.id" variant="on-glass" shape="round" :label="t(tool.label)" @click="move(tool.id)"><BIcon :name="tool.icon" /></BPressButton>
</template>
