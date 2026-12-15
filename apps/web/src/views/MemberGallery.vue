<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BPressButton, BSegmented, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { deviceKey } from '../lib/member-keys';
import { mineSource, openMine, type Photo, publishBody } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import FormField from './FormField.vue';
import PhotoShelf from './PhotoShelf.vue';
import PublishCard from './PublishCard.vue';
import SharedGallery from './SharedGallery.vue';

/**
 * 참여자 갤러리: 「내 그림」(봉인본을 이 기기에서 풀어 봄, SHARE-008) · 「공용」(SHARE-006).
 * 올리기는 내 그림 하나를 골라 동의한 뒤 풀어서 그림만, 「설정값도 함께」를 고른 때만 값도 보낸다.
 */
const props = defineProps<{ jobs: readonly JobDto[]; host: string; startShelf?: 'mine' | 'shared' }>();
const shelfOf = ref<'mine' | 'shared'>(props.startShelf ?? 'mine');
const shelves = computed(() => [
  { value: 'mine' as const, label: t('gallery.shelf.mine') },
  { value: 'shared' as const, label: t('gallery.shelf.shared') },
]);
const source = computed(() => mineSource(props.jobs));
// 만드는 중·실패는 홈(진행 칸·실패 줄)이 보인다. 갤러리는 방장처럼 그림만.
const mine = ref<InstanceType<typeof PhotoShelf>>();
const { busy, error, run } = useTask();

const recovery = ref('');
const unlock = () =>
  run(async () => {
    await deviceKey.unlock(recovery.value);
    recovery.value = '';
    await mine.value?.reload();
  });

const picked = ref<Photo & { src: string }>();
const pick = (p: Photo, src: string) => {
  picked.value = { ...p, src };
};
/** 2: 풀어서 그림만, 「설정값도 함께」를 고른 때만 값도. */
const publish = (p: Photo, withSettings: boolean) =>
  run(async () => {
    await sharedGalleryApi.member.publish(publishBody(await openMine(p.id), p.settings, withSettings));
    picked.value = undefined;
    shelfOf.value = 'shared';
  });
</script>
<template>
  <div class="mg">
    <BSegmented v-model="shelfOf" look="ink" class="seg" :label="t('gallery.filter.label')" :options="shelves" />
    <template v-if="shelfOf === 'mine'">
      <p class="b-meta">{{ t('share.mine.room', { host }) }}</p>
      <PublishCard v-if="picked" :src="picked.src" :alt="picked.alt" :can-settings="!!picked.settings" :busy="busy" :error="error" @cancel="picked = undefined" @publish="(w) => picked && publish(picked, w)" />
      <PhotoShelf ref="mine" :source="source" icon="photos" :empty="t('share.mine.none')" @select="pick">
        <template #locked>
          <form class="unlock" @submit.prevent="unlock">
            <FormField v-model="recovery" secret :label="t('share.account.recovery')" :error="error || undefined" @enter="unlock" />
            <BPressButton variant="primary" :disabled="!recovery.trim()" :loading="busy" @click="unlock">{{ t('gallery.shelf.unlock') }}</BPressButton>
          </form>
        </template>
      </PhotoShelf>
    </template>
    <SharedGallery v-else side="member" @compose="shelfOf = 'mine'" @exit="shelfOf = 'mine'" />
  </div>
</template>
<style scoped>
.mg{display:grid;gap:var(--gap-tile)}
.seg{max-width:360px}
.unlock{display:grid;gap:12px;width:min(100%,320px);text-align:left}
</style>
