<script setup lang="ts">
import {
  attachmentKind,
  CHANNEL_ABOUT_MAX,
  CHANNEL_MEMBER_MAX,
  CHANNEL_NAME_MAX,
  type ChannelDto,
  type ChannelError,
  POST_ATTACH_MAX,
  POST_TEXT_MAX,
} from '@bitten/contracts';
import {
  type AttachItem,
  BChannelBar,
  BChannelSheet,
  BCircleRow,
  BEmpty,
  BGlassBar,
  BIcon,
  BModalSheet,
  BPageBar,
  BPostCard,
  BPostComposer,
  BPostDetail,
  BPressButton,
  BSkeleton,
  t,
} from '@bitten/ui';
import { computed, ref } from 'vue';
import { useActivity } from '../lib/activity';
import { useCircle } from '../lib/circle';
import { dmDevice } from '../lib/dm-device';
import { useDockClaim } from '../lib/dock';
import { hostLikes, savesOf } from '../lib/feed';
import { useFeedNav } from '../lib/feed-nav';
import { ago, chatStamp } from '../lib/format';
import { SCREEN, useMedia } from '../lib/media';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { attachItems, feedPosts } from '../lib/post-draft';
import { sharedGalleryApi } from '../lib/share-api';
import { useComments, useMessages } from '../lib/social';
import { useChannels } from '../lib/use-channels';
import { usePostDraft } from '../lib/use-post-draft';
import ActivityView from './ActivityView.vue';
import ListEnd from './ListEnd.vue';
import MessagesView from './MessagesView.vue';
import ProfileView from './ProfileView.vue';

const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ remix: [prompt: string]; remove: [photo: Photo]; compose: []; exit: [] }>();
const api = computed(() => sharedGalleryApi[props.side]);
const ch = useChannels(api, () => reload());
const { channels, remaining, current: currentChannel } = ch;
// 채널을 바꾸면 그 채널 첫 쪽부터 서버에서 다시 받는다(SHARE-013 8).
const source = computed(() => sharedSource(api.value, currentChannel.value));
const { phase, items, srcs, more, loadMore, reload } = usePhotoList(source);
const saves = savesOf(props.side);
const likes = hostLikes(() => api.value);

const circle = useCircle(api, items);
const { row, person: shownPerson } = circle;
// 저장 탭: 피드에 온 글은 새 값(좋아요 수 등)으로, 아직 안 온 글은 저장 때 남긴 요약으로.
const savedItems = computed(() => saves.list.value.map((s) => items.value.find((p) => p.id === s.id) ?? (s as Photo)));

const openId = ref<string>();
// 프로필 격자는 피드에 아직 안 온 글도 연다: 그 글은 고른 것을 그대로 쓴다.
const picked = ref<Photo>();
const opened = computed(
  () =>
    items.value.find((p) => p.id === openId.value) ?? (picked.value?.id === openId.value ? picked.value : undefined),
);
const pick = (p: Photo) => {
  picked.value = p;
  openId.value = p.id;
};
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
const countOf = (p: Photo) => (p.id === openId.value ? talk.list.value.length : (p.comments ?? 0));
const closeDetail = () => {
  const p = opened.value;
  if (p) p.comments = talk.list.value.length;
  openId.value = undefined;
};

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
  dm.chat.lines.value.map((m) => {
    const at = chatStamp(m.at);
    return {
      id: m.id,
      mine: m.mine,
      text: m.text ?? sealedText,
      sealed: m.text === undefined,
      when: at.clock,
      day: at.day,
      ...(m.state ? { state: m.state } : {}),
    };
  }),
);
const act = useActivity(api, props.side);
const activityRows = computed(() =>
  act.list.value.map((a) => ({
    key: a.id,
    name: nameOfKey(a.author),
    src: circle.face(a.author),
    last: a.kind === 'like' ? t('activity.list.liked') : t('activity.list.commented', { text: a.text ?? '' }),
    when: ago(a.at),
    unread: a.at > act.seenAt.value ? 1 : 0,
    thumb: srcs.value[a.item] ?? undefined,
  })),
);
const fromActivity = (id: string) => {
  const item = act.list.value.find((a) => a.id === id)?.item;
  act.markSeen();
  circle.leave();
  if (item && items.value.some((p) => p.id === item)) openId.value = item;
};
const inActivity = computed(() => circle.place.value.kind === 'activity');
const leaveActivity = () => {
  act.markSeen();
  circle.leave();
};
const dmPeople = computed(() => circle.row.value.filter((p) => !p.me).sort((a, b) => Number(b.host) - Number(a.host)));
const narrow = useMedia(`not ${SCREEN.desktop}`);
const myKey = computed(() => circle.row.value.find((p) => p.me)?.key);
const channelSheet = ref(false);
const channelName = ch.nameOf;
const visibleItems = computed(() => feedPosts(items.value));
const postAttachments = (p: Photo): AttachItem[] => {
  if (p.attachments?.length) return attachItems({ id: p.id, attachments: p.attachments }, api.value.attachmentUrl);
  const src = srcs.value[p.id];
  return src ? [{ key: `${p.id}:0`, kind: 'image', src }] : [];
};

// 게시물 쓰기(SHARE-013)
const draft = usePostDraft(api, currentChannel, () => reload());
/** 3: 내 생성 결과는 갤러리에서 골라 올린다(설정값 함께 고르기 포함, SHARE-006 1~2). */
const pickMine = () => {
  draft.close();
  emit('compose');
};

const nav = useFeedNav({
  place: circle.place,
  myKey,
  unread: dm.unread,
  fresh: computed(() => act.fresh.value > 0),
  narrow,
  go: circle.go,
  visit: circle.visit,
  exit: () => emit('exit'),
  compose: draft.show,
  top: () => scrollTo({ top: 0, behavior: 'smooth' }),
});
useDockClaim(() => nav.showDock.value);
const inMessages = computed(() => circle.place.value.kind === 'inbox' || circle.place.value.kind === 'chat');
const remove = (p: Photo) => {
  openId.value = undefined;
  emit('remove', p);
};
const reloadAll = async () => {
  await Promise.all([reload(), circle.load(), dm.loadThreads(), act.load(), ch.load()]);
};
void act.load();
void ch.load();
defineExpose({ reload: reloadAll, items });
</script>
<template>
  <div class="feed" :aria-busy="phase === 'loading'">
    <MessagesView
      v-if="inMessages"
      :threads="threadRows"
      :people="dmPeople"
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
      @unlocked="dm.chat.load"
      @retry="dm.chat.retry"
      @discard="dm.chat.discard"
    />
    <ActivityView v-else-if="inActivity" :rows="activityRows" @back="leaveActivity" @open="fromActivity" />
    <ProfileView
      v-else-if="shownPerson"
      :side="side"
      :person="shownPerson"
      :saved="savedItems"
      :srcs="srcs"
      @back="circle.leave"
      @select="pick"
      @unsave="saves.set($event, false)"
      @changed="circle.load"
      @message="circle.go({ kind: 'chat', key: $event })"
    />
    <template v-else>
      <!-- 머리 한 줄: 채널 칩 · 채널 관리 · 화면 동작(글쓰기·활동·메시지). 줄을 쌓지 않아 아이콘이 한 기준선에 선다. -->
      <BPageBar sticky quiet class="head" :title="t('feed.dock.feed')" :actions="nav.head.value" @select="nav.run">
        <template v-if="phase === 'ready'" #title>
          <h2 class="b-tab-title">{{ t('feed.dock.feed') }}</h2>
          <BChannelBar v-model="currentChannel" class="chans" :channels="channels" @manage="channelSheet = true" />
        </template>
      </BPageBar>
      <BSkeleton v-if="phase === 'loading'" kind="post" :rows="2" :label="t('gallery.shelf.loading')" />
      <BEmpty v-else-if="phase === 'closed'" icon="lock" :title="t('gallery.shelf.closed')">{{ t('gallery.shelf.closedNote') }}</BEmpty>
      <BEmpty v-else-if="phase === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
        <template #action><BPressButton variant="secondary" @click="reload">{{ t('share.join.retry') }}</BPressButton></template>
      </BEmpty>
      <BEmpty v-else-if="!visibleItems.length" icon="photos">{{ t('gallery.shared.empty') }}</BEmpty>
      <BCircleRow v-else :people="row" @select="circle.visit" />
      <BPostCard
        v-for="p in visibleItems"
        :key="p.id"
        :liked="!!p.liked"
        :likes="likes.others(p)"
        @update:liked="likes.set(p, $event)"
        :saved="saves.has(p.id)"
        @update:saved="saves.set(p, $event)"
        :name="author(p).label"
        :avatar="circle.faceOf(p)"
        :when="ago(p.createdAt)"
        :channel="channelName(p.channel)"
        :pinned="p.pinned"
        :body="p.body ?? photoPrompt(p)"
        :attachments="postAttachments(p)"
        :sensitive="p.sensitive"
        :comments="countOf(p)"
        @open="openId = p.id"
        @profile="circle.visit(author(p).key)"
      />
      <ListEnd v-if="phase === 'ready'" :state="more" @more="loadMore" />
    </template>
    <Transition name="v-sheet">
      <BModalSheet v-if="draft.open.value" dialog fit :title="t('feed.post.compose')" :close-label="t('viewer.close.label')" @close="draft.close">
        <BPostComposer
          v-model:body="draft.body.value"
          :attachments="draft.attachments.value"
          @update:attachments="draft.setAttachments"
          v-model:channel="draft.channel.value"
          v-model:sensitive="draft.sensitive.value"
          v-model:agreed="draft.agreed.value"
          :channels="channels"
          :text-max="POST_TEXT_MAX"
          :attach-max="POST_ATTACH_MAX"
          :busy="draft.busy.value"
          :notice="draft.notice.value"
          @add="draft.add"
          @publish="draft.publish"
        >
          <template #sources><BPressButton variant="secondary" @click="pickMine"><BIcon name="photos" :size="18" />{{ t('feed.compose.fromMine') }}</BPressButton></template>
        </BPostComposer>
      </BModalSheet>
    </Transition>
    <Transition name="v-sheet">
      <BModalSheet v-if="channelSheet" :title="t('feed.channel.manage')" :close-label="t('viewer.close.label')" @close="channelSheet = false">
        <BChannelSheet
          :channels="channels"
          :remaining="remaining"
          :limit="CHANNEL_MEMBER_MAX"
          :name-max="CHANNEL_NAME_MAX"
          :about-max="CHANNEL_ABOUT_MAX"
          :reorder="side === 'owner'"
          :busy="ch.busy.value"
          :error="ch.error.value"
          @create="ch.create"
          @update="ch.update"
          @remove="ch.remove"
          @reorder="ch.reorder"
        />
      </BModalSheet>
    </Transition>
    <Transition name="v-sheet">
      <BModalSheet v-if="opened" wide :title="t('feed.post.comment')" :close-label="t('viewer.close.label')" @close="closeDetail">
        <BPostDetail
          :liked="!!opened.liked"
        :likes="likes.others(opened)"
        @update:liked="likes.set(opened, $event)"
          :saved="saves.has(opened.id)"
          @update:saved="saves.set(opened, $event)"
          :name="author(opened).label"
          :avatar="circle.faceOf(opened)"
          :when="ago(opened.createdAt)"
          :src="srcs[opened.id] ?? api.fileUrl(opened.id)"
          :alt="opened.alt"
          :sensitive="opened.sensitive"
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
    <Teleport to="body">
      <BGlassBar v-if="nav.showDock.value" class="dock" icon-only :label="t('feed.dock.label')" :items="nav.dock.value" :current="nav.current.value" @select="nav.run" />
    </Teleport>
  </div>
</template>
<style scoped>
.head.head{padding-left:8px}
.chans{flex:1;min-width:0}
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
.dock{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:25}
</style>
