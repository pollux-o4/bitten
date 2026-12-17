<script setup lang="ts">
import { BEmpty, BPressButton, BProfileGrid, BProfileHead, BSegmented, BSkeleton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { faceOf, type Person } from '../lib/feed';
import { usePhotoList } from '../lib/photo-list';
import { authorSource, type Photo } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import FeedPage from './FeedPage.vue';
import ListEnd from './ListEnd.vue';
import ProfileEditSheet from './ProfileEditSheet.vue';

/**
 * SHARE-009 프로필: 피드 안의 한 사람 공간. 머리(BProfileHead) → 게시물·저장 탭 → 3칸 격자.
 * 게시물은 그 사람 글만 한 쪽씩 따로 받는다(피드를 덜 내려도 격자가 다 찬다). 저장 탭은 이 기기에 남긴 요약. 편집은 내 프로필만.
 */
const props = defineProps<{
  side: keyof typeof sharedGalleryApi;
  person: Person;
  saved: readonly Photo[];
  srcs: Readonly<Record<string, string | null | undefined>>;
}>();
const emit = defineEmits<{
  select: [photo: Photo];
  unsave: [photo: Photo];
  back: [];
  changed: [];
  message: [key: string];
}>();
const api = computed(() => sharedGalleryApi[props.side]);
const tab = ref<'posts' | 'saved'>('posts');
const tabs = [
  { value: 'posts' as const, label: t('profile.tab.posts'), icon: 'grid' as const },
  { value: 'saved' as const, label: t('profile.tab.saved'), icon: 'bookmark' as const },
];
const own = usePhotoList(computed(() => authorSource(api.value, props.person.key)));
const posts = own.items;
type Srcs = Readonly<Record<string, string | null | undefined>>;
const cells = (list: readonly Photo[], srcs: Srcs) =>
  list.map((p) => ({ id: p.id, src: srcs[p.id] ?? undefined, alt: p.alt, sensitive: p.sensitive }));
const savedTab = computed(() => tab.value === 'saved' && props.person.me);
// 저장 탭은 피드에 아직 안 온 글도 그림 주소를 바로 만든다(공용 그림 주소는 id만으로 정해진다).
const savedSrcs = computed<Srcs>(() =>
  Object.fromEntries(props.saved.map((p) => [p.id, props.srcs[p.id] ?? api.value.fileUrl(p.id)])),
);
const shown = computed(() =>
  savedTab.value ? cells(props.saved, savedSrcs.value) : cells(posts.value, own.srcs.value),
);
// 그림을 못 받은 저장 칸(지워졌거나 공유가 끊긴 글)은 열지 않고 누르면 저장 해제.
const gone = ref(new Set<string>());
const select = (id: string) => {
  const p = (savedTab.value ? props.saved : posts.value).find((x) => x.id === id);
  if (!p) return;
  if (savedTab.value && gone.value.has(id)) emit('unsave', p);
  else emit('select', p);
};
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
    <BSkeleton v-if="!savedTab && own.phase.value === 'loading'" class="posts" kind="grid" :rows="3" :label="t('gallery.shelf.loading')" />
    <BProfileGrid v-else :key="tab" class="posts" :items="shown" :gone-label="savedTab ? t('profile.saved.gone') : undefined" @select="select" @gone="gone.add($event)">
      <template #empty>
        <BEmpty v-if="!savedTab && own.phase.value === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
          <template #action><BPressButton variant="secondary" @click="own.reload">{{ t('list.more.retry') }}</BPressButton></template>
        </BEmpty>
        <BEmpty v-else icon="photos">{{ savedTab ? t('profile.empty.saved') : t('profile.empty.posts') }}</BEmpty>
      </template>
    </BProfileGrid>
    <ListEnd v-if="!savedTab && own.phase.value === 'ready'" class="posts" kind="grid" :state="own.more.value" @more="own.loadMore" />
    <ProfileEditSheet :open="editing" :api="api" :person="person" :face="face" :posts="cells(posts, own.srcs.value)" @close="editing = false" @saved="emit('changed')" />
  </FeedPage>
</template>
<style scoped>
@media (min-width:600px){.posts{padding:0 16px}}
.tabs{margin:4px 16px 12px}
</style>
