<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BBentoGrid, BMediaTile, BPressButton, BSegmented, BTile, BToggle, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { b64url } from '../lib/bytes';
import { deviceKey } from '../lib/member-keys';
import { mineSource, openMine, type Photo } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import FormField from './FormField.vue';
import PhotoShelf from './PhotoShelf.vue';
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
/** 아직 그림이 없는 작업(만드는 중·실패)은 목록 위에 상태로만 보인다. */
const pending = computed(() => props.jobs.filter((j) => !j.assetIds.length));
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
const agreed = ref(false);
const withSettings = ref(false);
const pick = (p: Photo, src: string) => {
  picked.value = { ...p, src };
  agreed.value = false;
  withSettings.value = false;
};
/** 2·3: 동의는 맨 아래(누르기 바로 위), 설정값은 기본 꺼짐. */
const options = computed(() => [
  { key: 'settings', model: withSettings, label: t('gallery.shared.withSettings') },
  { key: 'agree', model: agreed, label: t('gallery.shared.agree') },
]);
const publish = (p: Photo) =>
  run(async () => {
    const image = b64url(await openMine(p.id));
    await sharedGalleryApi.member.publish({
      image,
      agreed: agreed.value,
      ...(withSettings.value && p.settings ? { settings: p.settings } : {}),
    });
    picked.value = undefined;
    shelfOf.value = 'shared';
  });
</script>
<template>
  <div class="mg">
    <BSegmented v-model="shelfOf" look="ink" class="seg" :label="t('gallery.filter.label')" :options="shelves" />
    <template v-if="shelfOf === 'mine'">
      <p class="b-meta">{{ t('share.mine.room', { host }) }}</p>
      <BTile v-if="picked" :span="4" class="publish" :label="t('gallery.shared.publish')">
        <BMediaTile bleed :span="4" :src="picked.src" :alt="picked.alt" />
        <label v-for="o in options" :key="o.key" class="opt"><BToggle v-model="o.model.value" :label="o.label" /><span aria-hidden="true">{{ o.label }}</span></label>
        <p v-if="error" class="b-err" role="alert">{{ error }}</p>
        <div class="acts">
          <BPressButton variant="secondary" @click="picked = undefined">{{ t('common.action.cancel') }}</BPressButton>
          <BPressButton variant="primary" :disabled="!agreed" :loading="busy" @click="publish(picked)">{{ t('gallery.shared.publish') }}</BPressButton>
        </div>
      </BTile>
      <BBentoGrid v-if="pending.length" photos>
        <BTile v-for="j in pending" :key="j.id" :span="1" class="wait" role="status">{{ t(j.status === 'failed' ? 'share.mine.failed' : 'share.mine.waiting') }}</BTile>
      </BBentoGrid>
      <PhotoShelf ref="mine" :source="source" icon="photos" :empty="t('share.mine.none')" @select="pick">
        <template #locked>
          <form class="unlock" @submit.prevent="unlock">
            <FormField v-model="recovery" secret :label="t('share.account.recovery')" :error="error || undefined" @enter="unlock" />
            <BPressButton variant="primary" :disabled="!recovery.trim()" :loading="busy" @click="unlock">{{ t('gallery.shelf.unlock') }}</BPressButton>
          </form>
        </template>
      </PhotoShelf>
    </template>
    <SharedGallery v-else side="member" />
  </div>
</template>
<style scoped>
.mg{display:grid;gap:var(--gap-tile)}
.seg{max-width:360px}
.publish{display:grid;gap:12px}
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}
.wait{aspect-ratio:1;display:grid;place-items:center;text-align:center;font-size:var(--fs-footnote);color:var(--ink-muted);padding:8px}
.opt{display:flex;align-items:center;gap:12px;cursor:pointer}
.unlock{display:grid;gap:12px;width:min(100%,320px);text-align:left}
</style>
