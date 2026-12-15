<script setup lang="ts">
import type { ProfileDto } from '@bitten/contracts';
import { BCircleRow, BEmpty, BFeedPost, BModalSheet, BPostDetail, BPressButton, t } from '@bitten/ui';
import { computed, onMounted, ref, watch } from 'vue';
import { circlePeople, deviceReactions } from '../lib/feed';
import { ago } from '../lib/format';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import ProfileView from './ProfileView.vue';

/**
 * SHARE-006 피드: 서클이 올린 그림을 한 장씩 크게 보는 세로 피드(갤러리 격자와 따로).
 * 목록·상태 갈래는 usePhotoList(UI-012), 서클·반응 규칙은 lib/feed, 그리기는 ui 부품이 한다.
 * 반응은 아직 계약이 없어 이 기기 메모리(deviceReactions)에만 남는다(다른 사람 수는 0).
 * 서클·게시물의 사람을 누르면 그 사람 프로필(SHARE-009)로 바뀐다.
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ remix: [prompt: string]; remove: [photo: Photo] }>();
const source = computed(() => sharedSource(sharedGalleryApi[props.side]));
const { phase, items, srcs, reload } = usePhotoList(source);
const api = computed(() => sharedGalleryApi[props.side]);
const react = deviceReactions;

// SHARE-009: 프로필은 한 번 불러 서클·게시물·프로필이 같이 쓴다. 실패하면 목록만으로(옛 host).
const profiles = ref<ProfileDto[]>([]);
const loadProfiles = async () => {
  profiles.value = await api.value.profiles().catch(() => []);
};
onMounted(loadProfiles);
watch(() => props.side, loadProfiles);
const people = computed(() => circlePeople(items.value, profiles.value));
const personOf = computed(() => new Map(people.value.map((p) => [p.key, p])));
const avatarOf = (p: Photo) => {
  const id = personOf.value.get(author(p).key)?.avatar;
  return id ? api.value.fileUrl(id) : undefined;
};
const circle = computed(() =>
  people.value.map((p) => ({
    key: p.key,
    name: p.name,
    me: p.me,
    src: p.avatar ? api.value.fileUrl(p.avatar) : undefined,
  })),
);
const viewing = ref<string>();
const shownPerson = computed(() => (viewing.value ? personOf.value.get(viewing.value) : undefined));
const postsOf = computed(() => items.value.filter((p) => author(p).key === viewing.value));
const savedItems = computed(() => items.value.filter((p) => react.of(p.id).saved));
const me = t('gallery.shared.me');

const openId = ref<string>();
const opened = computed(() => items.value.find((p) => p.id === openId.value));
const myAvatar = computed(() => {
  const id = people.value.find((p) => p.me)?.avatar;
  return id ? api.value.fileUrl(id) : undefined;
});
const comments = computed(() =>
  opened.value
    ? react.of(opened.value.id).comments.map((c) => ({ ...c, when: ago(c.at), avatar: myAvatar.value }))
    : [],
);
const remove = (p: Photo) => {
  openId.value = undefined;
  emit('remove', p);
};
/** 목록이 다시 오면(올리기·내리기) 게시물 수·아바타도 다시. */
const reloadAll = async () => {
  await Promise.all([reload(), loadProfiles()]);
};
defineExpose({ reload: reloadAll, items });
</script>
<template>
  <div class="feed" :aria-busy="phase === 'loading'">
    <BEmpty v-if="phase === 'loading'" icon="photos">{{ t('gallery.shelf.loading') }}</BEmpty>
    <BEmpty v-else-if="phase === 'closed'" icon="lock" :title="t('gallery.shelf.closed')">{{ t('gallery.shelf.closedNote') }}</BEmpty>
    <BEmpty v-else-if="phase === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
      <template #action><BPressButton variant="secondary" @click="reload">{{ t('share.join.retry') }}</BPressButton></template>
    </BEmpty>
    <BEmpty v-else-if="!items.length" icon="photos">{{ t('gallery.shared.empty') }}</BEmpty>
    <ProfileView
      v-else-if="shownPerson"
      :side="side"
      :person="shownPerson"
      :posts="postsOf"
      :saved="savedItems"
      :srcs="srcs"
      @back="viewing = undefined"
      @select="openId = $event"
      @changed="loadProfiles"
    />
    <template v-else>
      <BCircleRow :people="circle" @select="viewing = $event" />
      <BFeedPost
        v-for="p in items"
        :key="p.id"
        v-model:liked="react.of(p.id).liked"
        v-model:saved="react.of(p.id).saved"
        :name="author(p).label"
        :avatar="avatarOf(p)"
        :when="ago(p.createdAt)"
        :src="srcs[p.id] ?? undefined"
        :alt="p.alt"
        :caption="photoPrompt(p)"
        :comments="react.of(p.id).comments.length"
        @remix="emit('remix', photoPrompt(p) ?? '')"
        @open="openId = p.id"
        @profile="viewing = author(p).key"
      />
    </template>
    <Transition name="v-sheet">
      <BModalSheet v-if="opened" wide :title="t('feed.post.comment')" :close-label="t('viewer.close.label')" @close="openId = undefined">
        <BPostDetail
          v-model:liked="react.of(opened.id).liked"
          v-model:saved="react.of(opened.id).saved"
          :name="author(opened).label"
          :avatar="avatarOf(opened)"
          :when="ago(opened.createdAt)"
          :src="srcs[opened.id] ?? undefined"
          :alt="opened.alt"
          :caption="photoPrompt(opened)"
          :comments="comments"
          :removable="!!opened.removable"
          @remix="emit('remix', photoPrompt(opened) ?? '')"
          @remove="remove(opened)"
          @comment="react.comment(opened.id, me, $event)"
        />
      </BModalSheet>
    </Transition>
  </div>
</template>
<style scoped>
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
</style>
