<script setup lang="ts">
import { BEmpty, BPressButton, BProfileGrid, BProfileHead, BSegmented, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { faceOf, type Person } from '../lib/feed';
import type { Photo } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import FeedPage from './FeedPage.vue';
import ProfileEditSheet from './ProfileEditSheet.vue';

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
const api = computed(() => sharedGalleryApi[props.side]);
const tab = ref<'posts' | 'saved'>('posts');
const tabs = [
  { value: 'posts' as const, label: t('profile.tab.posts'), icon: 'grid' as const },
  { value: 'saved' as const, label: t('profile.tab.saved'), icon: 'bookmark' as const },
];
const cells = (list: readonly Photo[]) =>
  list.map((p) => ({ id: p.id, src: props.srcs[p.id] ?? undefined, alt: p.alt, sensitive: p.sensitive }));
const shown = computed(() => cells(tab.value === 'saved' && props.person.me ? props.saved : props.posts));
const face = computed(() => faceOf(api.value, props.person));
const hostBadge = computed(() =>
  props.person.host && props.person.name !== t('gallery.shelf.host') ? t('gallery.shelf.host') : undefined,
);
const editing = ref(false);
</script>
<template>
  <FeedPage dock :label="person.name" :title="person.name" :back-label="t('profile.nav.back')" @back="emit('back')">
    <BProfileHead :name="person.name" :src="face" :bio="person.bio" :posts="person.posts" :badge="hostBadge" :editable="person.me" @edit="editing = true">
      <template #actions>
        <BPressButton v-if="person.me" variant="secondary" @click="editing = true">{{ t('profile.edit.open') }}</BPressButton>
        <BPressButton v-else variant="secondary" @click="emit('message', person.key)">{{ t('profile.head.message') }}</BPressButton>
      </template>
    </BProfileHead>
    <BSegmented v-if="person.me" v-model="tab" look="ink" class="tabs" :label="t('profile.tab.label')" :options="tabs" />
    <BProfileGrid class="posts" :items="shown" @select="emit('select', $event)">
      <template #empty>
        <BEmpty icon="photos">{{ tab === 'saved' ? t('profile.empty.saved') : t('profile.empty.posts') }}</BEmpty>
      </template>
    </BProfileGrid>
    <ProfileEditSheet :open="editing" :api="api" :person="person" :face="face" :posts="cells(posts)" @close="editing = false" @saved="emit('changed')" />
  </FeedPage>
</template>
<style scoped>
@media (min-width:600px){.posts{padding:0 16px}}
.tabs{margin:4px 16px 12px}
</style>
