<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BMenuItem, t } from '@bitten/ui';
import { computed } from 'vue';
import { ACTIONS_AT, type AssetActionId, assetAction } from '../lib/asset-actions';
import { useOwnerAssist } from '../lib/assist-owner';
import { useGallery } from '../lib/gallery-port';

/** GAL-001 · ADR-0022: 주인 뷰어의 더보기 줄(입력으로 쓰기·Grub에게 묻기·비밀 폴더 등) */
const props = defineProps<{ photo: AssetDto; move: (id: AssetActionId) => Promise<void> }>();
const emit = defineEmits<{ close: []; input: [id: string] }>();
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
</script>
<template>
  <BMenuItem v-if="photo.media !== 'audio'" icon="photos" :label="t('gallery.input.use')" @click="emit('input', photo.id)" />
  <BMenuItem v-if="askable" icon="sparkles" :label="t('assist.image.ask')" @click="askAbout" />
  <BMenuItem v-for="tool in TOOLS" :key="tool.id" :icon="tool.icon" :label="t(tool.label)" @click="move(tool.id)" />
</template>
