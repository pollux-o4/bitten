<script setup lang="ts">
import type { AssetDto } from '@bitten/contracts';
import { BBentoGrid, BEmpty, BIcon, BMediaTile, BPressButton, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from '../lib/api';
import { altText } from '../lib/format';
import { publishBody } from '../lib/photo-source';
import { assetBlob } from '../lib/share';
import { sharedGalleryApi } from '../lib/share-api';
import { useBitten } from '../lib/store';
import { useTask } from '../lib/task';
import PublishCard from './PublishCard.vue';
import SharedGallery from './SharedGallery.vue';

/** SHARE-006 5: 방장 갤러리 「공용」. 방장도 내 그림 하나를 골라 동의하고 올린다(방장 그림은 평문이라 바로 보낸다). */
const emit = defineEmits<{ exit: [] }>();
const { state } = useBitten();
const PICK_MAX = 24;
const recent = computed(() => state.assets.slice(0, PICK_MAX));
const picking = ref(false);
const picked = ref<AssetDto>();
const gallery = ref<InstanceType<typeof SharedGallery>>();
const { busy, error, run } = useTask();
const close = () => {
  picking.value = false;
  picked.value = undefined;
};
const publish = (a: AssetDto, withSettings: boolean) =>
  run(async () => {
    const bytes = new Uint8Array(await (await assetBlob(a.id)).arrayBuffer());
    await sharedGalleryApi.owner.publish(publishBody(bytes, { prompt: a.prompt }, withSettings));
    close();
    await gallery.value?.reload();
  });
</script>
<template>
  <SharedGallery ref="gallery" side="owner" @compose="picking = true" @exit="emit('exit')">
    <template #action>
      <BPressButton v-if="!picking" variant="primary" @click="picking = true"><BIcon name="plus" :size="16" />{{ t('gallery.shared.publish') }}</BPressButton>
    </template>
    <template #lead>
      <PublishCard v-if="picked" :src="api.fileUrl(picked.id)" :alt="altText(picked.prompt)" :can-settings="!!picked.prompt" :busy="busy" :error="error" @cancel="close" @publish="(w) => picked && publish(picked, w)" />
      <BTile v-else-if="picking" :span="4" class="pick">
        <div class="pick-head">
          <p class="title">{{ t('gallery.shared.pick') }}</p>
          <BPressButton variant="plain" @click="close">{{ t('common.action.cancel') }}</BPressButton>
        </div>
        <BEmpty v-if="!recent.length" icon="photos">{{ t('gallery.shared.pickNone') }}</BEmpty>
        <BBentoGrid v-else photos>
          <BMediaTile v-for="a in recent" :key="a.id" :span="1" :ratio="1" :src="api.fileUrl(a.id, 'thumb')" :alt="altText(a.prompt)" @select="picked = a" />
        </BBentoGrid>
      </BTile>
    </template>
  </SharedGallery>
</template>
<style scoped>
.pick{display:grid;gap:12px}
.pick-head{display:flex;align-items:center;justify-content:space-between}
.title{margin:0;font-weight:600}
</style>
