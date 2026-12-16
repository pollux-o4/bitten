<script setup lang="ts">
import { memberName, profileBio } from '@bitten/contracts';
import { BError, BIcon, BModalSheet, BPressButton, BWell, t } from '@bitten/ui';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { saveAvatarProfile, useAvatarDraft } from '../lib/avatar-draft';
import type { Person } from '../lib/feed';
import { useGallery } from '../lib/gallery-port';
import type { SharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';
import AvatarPicks from './AvatarPicks.vue';
import AvatarPool from './AvatarPool.vue';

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
// 갤러리를 아직 안 열었으면 풀이 비어 있으니 그때만 불러온다(그동안은 「불러오는 중」).
const poolLoading = ref(false);
const toPool = async () => {
  step.value = 'pool';
  if (gallery.photos.value.length) return;
  poolLoading.value = true;
  await gallery.reload().catch(() => {});
  poolLoading.value = false;
};
const notice = ref('');
watch(draft.choice, () => {
  notice.value = '';
});
// 등록해 둔 그림 칸은 게시물 아바타가 아닐 때만(둘이 함께 오지 않는다).
const own = computed(() => (props.person.avatarAt !== undefined && !props.person.avatar ? props.face : undefined));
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
      // 이름은 바꾼 때만: 비어 있던 이름에 표시용 「방장」·「나」가 저장되지 않게.
      { ...(name.value.ok !== props.person.name ? { name: name.value.ok } : {}), bio: bio.value.ok },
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
        <AvatarPool v-if="step === 'pool'" :photos="gallery.photos.value" :loading="poolLoading" :thumb="gallery.thumb" @pick="pickPool" />
        <div v-else class="edit">
          <p class="label">{{ t('profile.edit.avatar') }}</p>
          <AvatarPicks :draft="draft" :name="draftName.trim() || person.name" :own="own" :posts="posts" @browse="toPool" @reject="notice = t('profile.edit.fileType')" />
          <p class="label">{{ t('profile.edit.name') }}</p>
          <BWell v-model="draftName" :label="t('profile.edit.name')" :placeholder="t('profile.edit.namePlaceholder')" :rows="1" @enter="canSave && save()" />
          <p class="b-meta count" :class="{ over: 'rejected' in name }">{{ 'rejected' in name ? (name.rejected === 'empty' ? t('profile.edit.nameEmpty') : t('profile.edit.nameLong')) : t('profile.edit.nameHint', { n: [...draftName.trim()].length }) }}</p>
          <p class="label">{{ t('profile.edit.bio') }}</p>
          <BWell v-model="draftBio" :label="t('profile.edit.bio')" :placeholder="t('profile.edit.bio')" :rows="2" />
          <p class="b-meta count" :class="{ over: 'rejected' in bio }">{{ 'rejected' in bio ? t('profile.edit.bioLong') : t('profile.edit.bioHint', { n: [...draftBio.trim()].length }) }}</p>
          <BError :text="error || notice" />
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
.count{margin:-4px 0 0;text-align:right;font-variant-numeric:tabular-nums}
.count.over{color:var(--danger)}
</style>
