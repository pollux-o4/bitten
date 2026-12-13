<script setup lang="ts">
import { BMediaTile, BPressButton, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { ago } from '../lib/format';
import { type Photo, sharedSource } from '../lib/photo-source';
import { type SharedGalleryApi, sharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import PhotoShelf from './PhotoShelf.vue';

/** SHARE-006 공용 갤러리 보기·내리기(방장·참여자 공통). 올리기는 내 그림 쪽에서(MemberGallery). */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const api = computed<SharedGalleryApi>(() => sharedGalleryApi[props.side]);
const source = computed(() => sharedSource(api.value));
const shelf = ref<InstanceType<typeof PhotoShelf>>();
const open = ref<Photo>();
const { busy, error, run } = useTask();
const remove = (p: Photo) =>
  run(async () => {
    await api.value.remove(p.id);
    open.value = undefined;
    await shelf.value?.reload();
  });
</script>
<template>
  <div class="shared">
    <BTile v-if="open" :span="4" class="detail">
      <BMediaTile bleed :span="4" :src="api.fileUrl(open.id)" :alt="open.alt" />
      <p class="b-meta">{{ open.by ?? t('gallery.shelf.host') }} · {{ ago(open.createdAt) }}</p>
      <p v-if="error" class="b-err" role="alert">{{ error }}</p>
      <div class="acts">
        <BPressButton variant="secondary" @click="open = undefined">{{ t('common.action.back') }}</BPressButton>
        <BPressButton v-if="open.removable" variant="secondary" class="danger" :loading="busy" @click="remove(open)">{{ t('gallery.shared.remove') }}</BPressButton>
      </div>
    </BTile>
    <PhotoShelf ref="shelf" :source="source" icon="photos" :empty="t('gallery.shared.empty')" @select="(p) => (open = p)" />
  </div>
</template>
<style scoped>
.shared{display:grid;gap:var(--gap-tile)}
.detail{display:grid;gap:12px}
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.danger{color:var(--danger)}
</style>
