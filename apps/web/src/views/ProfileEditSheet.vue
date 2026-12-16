<script setup lang="ts">
import { memberName, profileBio } from '@bitten/contracts';
import { BBentoGrid, BError, BIcon, BMediaTile, BModalSheet, BPressButton, BWell, t } from '@bitten/ui';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { saveAvatarProfile, useAvatarDraft } from '../lib/avatar-draft';
import type { Person } from '../lib/feed';
import { altText } from '../lib/format';
import { useGallery } from '../lib/gallery-port';
import type { SharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import AvatarPicks from './AvatarPicks.vue';

/**
 * SHARE-009 프로필 편집 시트(SRP): 아바타·이름·소개 편집 상태와 저장만 담당.
 */
const props = defineProps<{
  open: boolean;
  api: Pick<SharedGalleryApi, 'updateProfile' | 'setAvatar'>;
  person: Person;
  face?: string | undefined;
  posts: readonly { id: string; alt: string; src?: string | undefined }[];
}>();
const emit = defineEmits<{ close: []; saved: [] }>();

const gallery = useGallery();
const step = ref<'edit' | 'pool'>('edit');
const draftName = ref('');
const draftBio = ref('');
const draft = useAvatarDraft();
onBeforeUnmount(draft.release);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      draftName.value = props.person.name;
      draftBio.value = props.person.bio ?? '';
      draft.reset(props.person);
      step.value = 'edit';
    } else {
      draft.release();
    }
  },
);

const close = () => {
  draft.release();
  emit('close');
};
const toPool = () => {
  step.value = 'pool';
  if (!gallery.photos.value.length) void gallery.reload();
};
const pickPool = (id: string) => {
  draft.takePool(id, gallery.thumb(id));
  step.value = 'edit';
};

const name = computed(() => memberName(draftName.value));
const bio = computed(() => profileBio(draftBio.value));
const canSave = computed(() => !('rejected' in name.value) && !('rejected' in bio.value));
const { busy, error, run } = useTask();
const save = () =>
  run(async () => {
    if ('rejected' in name.value || 'rejected' in bio.value) return;
    await saveAvatarProfile(
      props.api,
      { name: name.value.ok, bio: bio.value.ok },
      draft.choice.value,
      async (id) => (await gallery.publishable(id)).bytes,
    );
    close();
    emit('saved');
  });
</script>
<template>
  <Teleport to="body">
    <Transition name="v-sheet">
      <BModalSheet v-if="open" fit :title="step === 'pool' ? t('profile.edit.fromGallery') : t('profile.edit.title')" :close-label="t('viewer.close.label')" @close="close">
        <template v-if="step === 'pool'" #lead>
          <BPressButton variant="plain" shape="round" :label="t('profile.edit.back')" @click="step = 'edit'"><BIcon name="chevron" class="flip" :size="18" /></BPressButton>
        </template>
        <div v-if="step === 'pool'">
          <p v-if="!gallery.photos.value.length" class="b-meta empty">{{ t('profile.edit.galleryEmpty') }}</p>
          <BBentoGrid v-else photos class="pool">
            <BMediaTile v-for="p in gallery.photos.value" :key="p.id" :span="1" :ratio="1" :src="gallery.thumb(p.id)" :alt="altText(p.prompt)" @select="pickPool(p.id)" />
          </BBentoGrid>
        </div>
        <div v-else class="edit">
          <p class="label">{{ t('profile.edit.avatar') }}</p>
          <AvatarPicks :draft="draft" :name="draftName.trim() || person.name" :own="person.avatarAt !== undefined ? face : undefined" :posts="posts" @browse="toPool" />
          <p class="label">{{ t('profile.edit.name') }}</p>
          <BWell v-model="draftName" :label="t('profile.edit.name')" :placeholder="t('profile.edit.namePlaceholder')" :rows="1" @enter="canSave && save()" />
          <p class="b-meta count" :class="{ over: 'rejected' in name }">{{ 'rejected' in name ? (name.rejected === 'empty' ? t('profile.edit.nameEmpty') : t('profile.edit.nameLong')) : t('profile.edit.nameHint', { n: [...draftName.trim()].length }) }}</p>
          <p class="label">{{ t('profile.edit.bio') }}</p>
          <BWell v-model="draftBio" :label="t('profile.edit.bio')" :placeholder="t('profile.edit.bio')" :rows="2" />
          <p class="b-meta count" :class="{ over: 'rejected' in bio }">{{ 'rejected' in bio ? t('profile.edit.bioLong') : t('profile.edit.bioHint', { n: [...draftBio.trim()].length }) }}</p>
          <BError :text="error" />
        </div>
        <template v-if="step === 'edit'" #foot>
          <BPressButton variant="primary" :loading="busy" :disabled="!canSave" @click="save">{{ t('profile.edit.save') }}</BPressButton>
        </template>
      </BModalSheet>
    </Transition>
  </Teleport>
</template>
<style scoped>
.edit{display:flex;flex-direction:column;gap:10px}
.label{margin:0;font-weight:600}
.flip{transform:rotate(180deg)}
.empty{margin:0;padding:24px 14px;text-align:center}
.pool.b-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.count{margin:-4px 0 0;text-align:right;font-variant-numeric:tabular-nums}
.count.over{color:var(--danger)}
</style>
