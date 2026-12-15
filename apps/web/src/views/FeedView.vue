<script setup lang="ts">
import {
  BCircleRow,
  BEmpty,
  BFeedPost,
  BGlassBar,
  BIcon,
  BModalSheet,
  BPostDetail,
  BPressButton,
  type NavItem,
  t,
} from '@bitten/ui';
import { computed, ref } from 'vue';
import { useActivity } from '../lib/activity';
import { useCircle } from '../lib/circle';
import { dmDevice } from '../lib/dm-device';
import { useDockClaim } from '../lib/dock';
import { deviceSaves, hostLikes } from '../lib/feed';
import { ago, chatStamp } from '../lib/format';
import { SCREEN, useMedia } from '../lib/media';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';
import { useComments, useMessages } from '../lib/social';
import ActivityView from './ActivityView.vue';
import MessagesView from './MessagesView.vue';
import ProfileView from './ProfileView.vue';

/**
 * SHARE-006 피드: 서클이 올린 그림을 한 장씩 크게 보는 세로 피드(갤러리 격자와 따로).
 * 목록·상태 갈래는 usePhotoList(UI-012), 서클·반응 규칙은 lib/feed, 그리기는 ui 부품이 한다.
 * 좋아요는 host 원본(SHARE-012, 낙관적 반영), 저장은 이 기기(deviceSaves). 하트는 활동, 「+」는 올리기(부르는 쪽).
 * 서클·게시물의 사람을 누르면 그 사람 프로필(SHARE-009)로 바뀐다.
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ remix: [prompt: string]; remove: [photo: Photo]; compose: []; exit: [] }>();
const source = computed(() => sharedSource(sharedGalleryApi[props.side]));
const { phase, items, srcs, reload } = usePhotoList(source);
const api = computed(() => sharedGalleryApi[props.side]);
const saves = deviceSaves;
const likes = hostLikes(() => api.value);

const circle = useCircle(api, items);
const { row, person: shownPerson, postsOf } = circle;
const savedItems = computed(() => items.value.filter((p) => saves.of(p.id).saved));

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
// SHARE-012: 활동(남이 내 그림에 남긴 일). 열면 본 것으로, 줄을 누르면 그 그림의 댓글 시트.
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
const openActivity = () => {
  circle.go({ kind: 'activity' });
};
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
// 새 대화 후보: 나 빼고, 방장 맨 앞(참여자가 가장 먼저 찾는 상대). 정렬은 안정적이라 나머지 순서는 서클 줄 그대로.
const dmPeople = computed(() => circle.row.value.filter((p) => !p.me).sort((a, b) => Number(b.host) - Number(a.host)));
// 피드 아래 막대(인스타그램 관례): 피드 본 화면에서만 앱 탭 막대 자리를 빌린다. 대화·프로필 같은 아래 단계는 제 머리의 '뒤로'로 나온다.
const narrow = useMedia(`not ${SCREEN.desktop}`);
const onFeed = computed(() => circle.place.value.kind === 'feed');
useDockClaim(() => narrow.value && onFeed.value);
const inboxLabel = computed(() =>
  dm.unread.value ? `${t('dm.inbox.open')} ${t('feed.dock.unread', { count: dm.unread.value })}` : t('dm.inbox.open'),
);
const dockItems = computed<NavItem[]>(() => {
  const unread = dm.unread.value;
  return [
    { id: 'exit', label: t('feed.dock.exit'), icon: 'photos' },
    { id: 'feed', label: t('feed.dock.feed'), icon: 'home' },
    { id: 'compose', label: t('feed.post.compose'), icon: 'plus' },
    {
      id: 'inbox',
      label: inboxLabel.value,
      icon: 'send',
      badge: unread,
    },
    { id: 'me', label: t('feed.dock.me'), icon: 'person' },
  ];
});
const myKey = computed(() => circle.row.value.find((p) => p.me)?.key);
const dockGo = (id: string) => {
  if (id === 'exit') emit('exit');
  else if (id === 'feed') scrollTo({ top: 0, behavior: 'smooth' });
  else if (id === 'compose') emit('compose');
  else if (id === 'inbox') circle.go({ kind: 'inbox' });
  else if (id === 'me' && myKey.value) circle.visit(myKey.value);
};
const inMessages = computed(() => circle.place.value.kind === 'inbox' || circle.place.value.kind === 'chat');
const remove = (p: Photo) => {
  openId.value = undefined;
  emit('remove', p);
};
/** 목록이 다시 오면(올리기·내리기) 게시물 수·아바타도 다시. */
const reloadAll = async () => {
  await Promise.all([reload(), circle.load(), dm.loadThreads(), act.load()]);
};
void act.load();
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
        <BPressButton v-if="!narrow" variant="plain" shape="round" :label="t('feed.post.compose')" @click="emit('compose')"><BIcon name="plus" /></BPressButton>
        <span class="grow" />
        <BPressButton variant="plain" shape="round" class="inbox" :label="t('activity.list.open')" @click="openActivity">
          <BIcon name="heart" />
          <span v-if="act.fresh.value" class="dot" aria-hidden="true" />
        </BPressButton>
        <!-- 넓은 화면은 아래 막대가 없어 머리에 둔다. -->
        <BPressButton v-if="!narrow" variant="plain" shape="round" class="inbox" :label="inboxLabel" @click="circle.go({ kind: 'inbox' })">
          <BIcon name="send" />
          <span v-if="dm.unread.value" class="badge">{{ dm.unread.value > 99 ? "99+" : dm.unread.value }}</span>
        </BPressButton>
      </div>
      <BEmpty v-if="!items.length" icon="photos">{{ t('gallery.shared.empty') }}</BEmpty>
      <BCircleRow v-else :people="row" @select="circle.visit" />
      <BFeedPost
        v-for="p in items"
        :key="p.id"
        :liked="!!p.liked"
        :likes="likes.others(p)"
        @update:liked="likes.set(p, $event)"
        v-model:saved="saves.of(p.id).saved"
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
          :liked="!!opened.liked"
        :likes="likes.others(opened)"
        @update:liked="likes.set(opened, $event)"
          v-model:saved="saves.of(opened.id).saved"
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
    <Teleport to="body">
      <BGlassBar v-if="narrow && onFeed" class="dock" icon-only :label="t('feed.dock.label')" :items="dockItems" current="feed" @select="dockGo" />
    </Teleport>
  </div>
</template>
<style scoped>
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
.bar{display:flex;align-items:center;padding:6px 4px 0}
.grow{flex:1}
.inbox{position:relative}
.dot{position:absolute;top:8px;right:8px;width:8px;height:8px;border-radius:50%;background:var(--danger)}
.badge{position:absolute;top:2px;right:0;min-width:18px;height:18px;padding:0 5px;border-radius:var(--r-pill);background:var(--danger);color:var(--on-tint);font-size:var(--fs-footnote);font-weight:650;line-height:18px;text-align:center}
/* 앱 탭 막대와 같은 자리·모양(빌린 자리, lib/dock). */
.dock{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:5}
</style>
