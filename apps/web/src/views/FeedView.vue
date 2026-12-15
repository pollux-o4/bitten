<script setup lang="ts">
import { BCircleRow, BEmpty, BFeedPost, BIcon, BModalSheet, BPostDetail, BPressButton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { useCircle } from '../lib/circle';
import { dmDevice } from '../lib/dm-device';
import { deviceReactions } from '../lib/feed';
import { ago } from '../lib/format';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useComments, useMessages } from '../lib/social';
import MessagesView from './MessagesView.vue';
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

const circle = useCircle(api, items);
const { row, person: shownPerson, postsOf } = circle;
const savedItems = computed(() => items.value.filter((p) => react.of(p.id).saved));

const openId = ref<string>();
const opened = computed(() => items.value.find((p) => p.id === openId.value));
// SHARE-010: 열린 그림의 댓글은 host가 원본. 사람 이름·아바타는 서클(useCircle)에서 author로 찾는다.
const talk = useComments(api, openId);
const nameOfKey = (key: string) => circle.people.value.get(key)?.name ?? t('feed.comment.gone');
const comments = computed(() =>
  talk.list.value.map((c) => ({
    id: c.id,
    who: nameOfKey(c.author),
    text: c.text,
    when: ago(c.at),
    avatar: circle.face(c.author),
    removable: c.removable,
  })),
);
// 열려 있는 동안 단 댓글 수를 피드 줄에도 곧바로 반영한다.
const countOf = (p: Photo) => (p.id === openId.value ? talk.list.value.length : (p.comments ?? 0));
const closeDetail = () => {
  const p = opened.value;
  if (p) p.comments = talk.list.value.length;
  openId.value = undefined;
};

// SHARE-011: 대화 목록(배지)과 열린 대화. 주소가 원본(useCircle.place).
const dm = useMessages(
  api,
  circle.chatWith,
  dmDevice(props.side, () => api.value),
);
const sealedText = t('dm.chat.sealed');
const threadRows = computed(() =>
  dm.threads.value.map((th) => ({
    key: th.with,
    name: nameOfKey(th.with),
    src: circle.face(th.with),
    last: th.last.text ?? sealedText,
    when: ago(th.last.at),
    unread: th.unread,
  })),
);
const chatPerson = computed(() => {
  const key = circle.chatWith.value;
  return key ? { key, name: nameOfKey(key), src: circle.face(key) } : undefined;
});
const chatLines = computed(() =>
  dm.chat.list.value.map((m) => ({
    id: m.id,
    mine: m.mine,
    text: m.text ?? sealedText,
    sealed: m.text === undefined,
    when: ago(m.at),
  })),
);
const inMessages = computed(() => circle.place.value.kind === 'inbox' || circle.place.value.kind === 'chat');
const remove = (p: Photo) => {
  openId.value = undefined;
  emit('remove', p);
};
/** 목록이 다시 오면(올리기·내리기) 게시물 수·아바타도 다시. */
const reloadAll = async () => {
  await Promise.all([reload(), circle.load(), dm.loadThreads()]);
};
defineExpose({ reload: reloadAll, items });
</script>
<template>
  <div class="feed" :aria-busy="phase === 'loading'">
    <MessagesView
      v-if="inMessages"
      :threads="threadRows"
      :people="circle.row.value.filter((p) => !p.me)"
      :chat="chatPerson"
      :messages="chatLines"
      :busy="dm.chat.busy.value"
      :error="dm.chat.error.value"
      :locked="dm.locked.value"
      :no-keys="dm.noKeys.value"
      :safety="dm.safety.value"
      :changed="dm.changed.value"
      @accept="dm.accept"
      @back="circle.leave"
      @open="circle.go({ kind: 'chat', key: $event })"
      @profile="circle.visit"
      @send="dm.chat.send"
    />
    <BEmpty v-else-if="phase === 'loading'" icon="photos">{{ t('gallery.shelf.loading') }}</BEmpty>
    <BEmpty v-else-if="phase === 'closed'" icon="lock" :title="t('gallery.shelf.closed')">{{ t('gallery.shelf.closedNote') }}</BEmpty>
    <BEmpty v-else-if="phase === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
      <template #action><BPressButton variant="secondary" @click="reload">{{ t('share.join.retry') }}</BPressButton></template>
    </BEmpty>
    <ProfileView
      v-else-if="shownPerson"
      :side="side"
      :person="shownPerson"
      :posts="postsOf"
      :saved="savedItems"
      :srcs="srcs"
      @back="circle.leave"
      @select="openId = $event"
      @changed="circle.load"
      @message="circle.go({ kind: 'chat', key: $event })"
    />
    <template v-else>
      <div class="bar">
        <BPressButton variant="plain" shape="round" class="inbox" :label="t('dm.inbox.open')" @click="circle.go({ kind: 'inbox' })">
          <BIcon name="send" />
          <span v-if="dm.unread.value" class="badge">{{ dm.unread.value > 99 ? "99+" : dm.unread.value }}</span>
        </BPressButton>
      </div>
      <BEmpty v-if="!items.length" icon="photos">{{ t('gallery.shared.empty') }}</BEmpty>
      <BCircleRow v-else :people="row" @select="circle.visit" />
      <BFeedPost
        v-for="p in items"
        :key="p.id"
        v-model:liked="react.of(p.id).liked"
        v-model:saved="react.of(p.id).saved"
        :name="author(p).label"
        :avatar="circle.faceOf(p)"
        :when="ago(p.createdAt)"
        :src="srcs[p.id] ?? undefined"
        :alt="p.alt"
        :caption="photoPrompt(p)"
        :comments="countOf(p)"
        @remix="emit('remix', photoPrompt(p) ?? '')"
        @open="openId = p.id"
        @profile="circle.visit(author(p).key)"
      />
    </template>
    <Transition name="v-sheet">
      <BModalSheet v-if="opened" wide :title="t('feed.post.comment')" :close-label="t('viewer.close.label')" @close="closeDetail">
        <BPostDetail
          v-model:liked="react.of(opened.id).liked"
          v-model:saved="react.of(opened.id).saved"
          :name="author(opened).label"
          :avatar="circle.faceOf(opened)"
          :when="ago(opened.createdAt)"
          :src="srcs[opened.id] ?? undefined"
          :alt="opened.alt"
          :caption="photoPrompt(opened)"
          :comments="comments"
          :removable="!!opened.removable"
          @remix="emit('remix', photoPrompt(opened) ?? '')"
          @remove="remove(opened)"
          @comment="talk.send"
          @uncomment="talk.remove"
          :busy="talk.busy.value"
        />
      </BModalSheet>
    </Transition>
  </div>
</template>
<style scoped>
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
.bar{display:flex;justify-content:flex-end;padding:6px 4px 0}
.inbox{position:relative}
.badge{position:absolute;top:2px;right:0;min-width:18px;height:18px;padding:0 5px;border-radius:var(--r-pill);background:var(--danger);color:var(--on-tint);font-size:var(--fs-footnote);font-weight:650;line-height:18px;text-align:center}
</style>
