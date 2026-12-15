<script setup lang="ts">
import { profileBio } from '@bitten/contracts';
import {
  BAvatarRing,
  BEmpty,
  BError,
  BIcon,
  BModalSheet,
  BPressButton,
  BProfileGrid,
  BProfileHead,
  BSegmented,
  BWell,
  t,
} from '@bitten/ui';
import { computed, onMounted, ref, useTemplateRef } from 'vue';
import type { Person } from '../lib/feed';
import type { Photo } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useTask } from '../lib/task';

/**
 * SHARE-009 프로필: 피드 안의 한 사람 공간. 머리(BProfileHead) → 게시물·저장 탭 → 3칸 격자.
 * 데이터는 FeedView가 한 번 불러 넘긴다(목록·프로필 중복 요청 없음). 편집은 내 프로필만.
 */
const props = defineProps<{
  side: keyof typeof sharedGalleryApi;
  person: Person;
  posts: readonly Photo[];
  saved: readonly Photo[];
  srcs: Readonly<Record<string, string | null | undefined>>;
}>();
const emit = defineEmits<{ select: [id: string]; back: []; changed: []; message: [key: string] }>();
// 피드 중간에서 들어와도 머리부터 보인다.
const root = useTemplateRef<HTMLElement>('root');
onMounted(() => root.value?.scrollIntoView({ block: 'start' }));
const api = computed(() => sharedGalleryApi[props.side]);
const tab = ref<'posts' | 'saved'>('posts');
const tabs = [
  { value: 'posts' as const, label: t('profile.tab.posts'), icon: 'grid' as const },
  { value: 'saved' as const, label: t('profile.tab.saved'), icon: 'bookmark' as const },
];
const cells = (list: readonly Photo[]) =>
  list.map((p) => ({ id: p.id, src: props.srcs[p.id] ?? undefined, alt: p.alt }));
const shown = computed(() => cells(tab.value === 'saved' && props.person.me ? props.saved : props.posts));
const avatarSrc = (id?: string) => (id ? api.value.fileUrl(id) : undefined);

// 편집 시트: 아바타는 내가 올린 그림 중 하나(SHARE-009 2), 소개는 profileBio 판정(3).
const editing = ref(false);
const draftBio = ref('');
const draftAvatar = ref<string | null>(null);
const open = () => {
  draftBio.value = props.person.bio ?? '';
  draftAvatar.value = props.person.avatar ?? null;
  editing.value = true;
};
const bio = computed(() => profileBio(draftBio.value));
const { busy, error, run } = useTask();
const save = () =>
  run(async () => {
    if ('rejected' in bio.value) return;
    await api.value.updateProfile({ bio: bio.value.ok, avatar: draftAvatar.value });
    editing.value = false;
    emit('changed');
  });
</script>
<template>
  <section ref="root" class="profile" :aria-label="person.name">
    <nav class="top">
      <BPressButton variant="plain" shape="round" :label="t('profile.nav.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
      <span class="title">{{ person.name }}</span>
    </nav>
    <BProfileHead :name="person.name" :src="avatarSrc(person.avatar)" :bio="person.bio" :posts="person.posts">
      <template #actions>
        <BPressButton v-if="person.me" variant="secondary" @click="open">{{ t('profile.edit.open') }}</BPressButton>
        <BPressButton v-else variant="secondary" @click="emit('message', person.key)">{{ t('profile.head.message') }}</BPressButton>
      </template>
    </BProfileHead>
    <BSegmented v-if="person.me" v-model="tab" look="ink" class="tabs" :label="t('profile.tab.label')" :options="tabs" />
    <BProfileGrid class="posts" :items="shown" @select="emit('select', $event)">
      <template #empty>
        <BEmpty icon="photos">{{ tab === 'saved' ? t('profile.empty.saved') : t('profile.empty.posts') }}</BEmpty>
      </template>
    </BProfileGrid>
    <Transition name="v-sheet">
      <BModalSheet v-if="editing" fit :title="t('profile.edit.title')" :close-label="t('viewer.close.label')" @close="editing = false">
        <div class="edit">
          <p class="label">{{ t('profile.edit.avatar') }}</p>
          <ul class="picks b-scroll-x">
            <li>
              <BPressButton variant="plain" class="pick" :class="{ on: draftAvatar === null }" :label="t('profile.edit.avatarReset')" :aria-pressed="draftAvatar === null" @click="draftAvatar = null">
                <BAvatarRing :name="person.name" ring="none" size="lg" />
              </BPressButton>
            </li>
            <li v-for="p in posts" :key="p.id">
              <BPressButton variant="plain" class="pick" :class="{ on: draftAvatar === p.id }" :label="p.alt || t('profile.edit.avatar')" :aria-pressed="draftAvatar === p.id" @click="draftAvatar = p.id">
                <BAvatarRing :name="person.name" :src="srcs[p.id] ?? undefined" ring="none" size="lg" />
              </BPressButton>
            </li>
          </ul>
          <p v-if="!posts.length" class="b-meta">{{ t('profile.edit.avatarNone') }}</p>
          <BWell v-model="draftBio" :label="t('profile.edit.bio')" :placeholder="t('profile.edit.bio')" :rows="2" />
          <p class="b-meta count" :class="{ over: 'rejected' in bio }">{{ 'rejected' in bio ? t('profile.edit.bioLong') : t('profile.edit.bioHint', { n: [...draftBio.trim()].length }) }}</p>
          <BError :text="error" />
        </div>
        <template #foot>
          <BPressButton variant="primary" :loading="busy" :disabled="'rejected' in bio" @click="save">{{ t('profile.edit.save') }}</BPressButton>
        </template>
      </BModalSheet>
    </Transition>
  </section>
</template>
<style scoped>
.profile{display:flex;flex-direction:column}
.top{display:flex;align-items:center;gap:4px;padding:4px 8px 0}
@media (min-width:600px){.posts{padding:0 16px}}
.title{font-weight:700;font-size:var(--fs-body)}
.tabs{margin:4px 16px 12px}
.edit{display:flex;flex-direction:column;gap:10px}
.label{margin:0;font-weight:600}
.picks{display:flex;gap:12px;margin:0;padding:6px;list-style:none}
.picks>li{flex:none}
.pick{padding:0;min-height:0;border-radius:50%;aspect-ratio:1;outline:2px solid transparent;outline-offset:2px}
.pick.on{outline-color:var(--tint)}
.count{margin:-4px 0 0;text-align:right;font-variant-numeric:tabular-nums}
.count.over{color:var(--danger)}
</style>
