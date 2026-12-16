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
  BModalSheet,
  BPageBar,
  BPostCard,
  BPostComposer,
  BPostDetail,
  BPressButton,
  t,
} from '@bitten/ui';
import { computed, onBeforeUnmount, ref } from 'vue';
import { useActivity } from '../lib/activity';
import { useCircle } from '../lib/circle';
import { dmDevice } from '../lib/dm-device';
import { useDockClaim } from '../lib/dock';
import { deviceSaves, hostLikes } from '../lib/feed';
import { useFeedNav } from '../lib/feed-nav';
import { ago, chatStamp } from '../lib/format';
import { ApiError } from '../lib/http';
import { SCREEN, useMedia } from '../lib/media';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { admitFiles, attachItems, channelErrorCopy, draftToDto, feedPosts } from '../lib/post-draft';
import { hostFeedApi, sharedGalleryApi } from '../lib/share-api';
import { useComments, useMessages } from '../lib/social';
import ActivityView from './ActivityView.vue';
import MessagesView from './MessagesView.vue';
import ProfileView from './ProfileView.vue';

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
const channels = ref<ChannelDto[]>([]);
const remaining = ref<number | null>(null);
const currentChannel = ref<string | undefined>();
const channelSheet = ref(false);
const channelBusy = ref(false);
const channelError = ref<string>();

const CHANNEL_CODES = new Set<string>(['channel.limit', 'channel.duplicate', 'channel.forbidden', 'channel.notFound']);
const toChannelError = (err: unknown): string =>
  err instanceof ApiError && err.code !== undefined && CHANNEL_CODES.has(err.code)
    ? channelErrorCopy(err.code as ChannelError)
    : t('gallery.shelf.failed');

async function loadChannels(): Promise<void> {
  try {
    const res = await api.value.channels();
    channels.value = res.channels;
    remaining.value = res.remaining;
    if (currentChannel.value && !res.channels.some((c) => c.id === currentChannel.value)) {
      currentChannel.value = undefined;
    }
  } catch {
    // 채널 목록이 아직 없거나 닫힌 상태면 빈 목록 유지.
  }
}

async function runChannel(fn: () => Promise<void>): Promise<void> {
  channelBusy.value = true;
  channelError.value = undefined;
  try {
    await fn();
    await loadChannels();
  } catch (err) {
    channelError.value = toChannelError(err);
  } finally {
    channelBusy.value = false;
  }
}
const onCreateChannel = (dto: { name: string; about?: string }) =>
  runChannel(async () => {
    await api.value.createChannel(dto);
  });
const onUpdateChannel = (id: string, dto: { name: string; about?: string }) =>
  runChannel(async () => {
    await api.value.updateChannel(id, dto);
  });
const onRemoveChannel = (id: string) =>
  runChannel(async () => {
    await api.value.removeChannel(id);
    if (currentChannel.value === id) currentChannel.value = undefined;
    await reload();
  });
const onReorderChannels = (ids: string[]) =>
  runChannel(async () => {
    await hostFeedApi.reorderChannels(ids);
  });

const channelName = (id?: string) => (id ? channels.value.find((c) => c.id === id)?.name : undefined);
const visibleItems = computed(() => feedPosts(items.value, currentChannel.value));
const postAttachments = (p: Photo): AttachItem[] => {
  if (p.attachments?.length) return attachItems({ id: p.id, attachments: p.attachments }, api.value.attachmentUrl);
  const src = srcs.value[p.id];
  return src ? [{ key: `${p.id}:0`, kind: 'image', src }] : [];
};

// 게시물 쓰기(SHARE-013)
const composerOpen = ref(false);
const draftBody = ref('');
const draftFiles = ref<File[]>([]);
const draftAttachments = ref<AttachItem[]>([]);
const draftChannel = ref<string | undefined>();
const draftSensitive = ref(false);
const draftAgreed = ref(false);
const draftNotice = ref<string>();
const draftBusy = ref(false);
const draftUrls = new Map<string, string>();
const draftFileByKey = new Map<string, File>();
let draftSeq = 0;

function clearDraft(): void {
  for (const u of draftUrls.values()) URL.revokeObjectURL(u);
  draftUrls.clear();
  draftFileByKey.clear();
  draftBody.value = '';
  draftFiles.value = [];
  draftAttachments.value = [];
  draftChannel.value = currentChannel.value;
  draftSensitive.value = false;
  draftAgreed.value = false;
  draftNotice.value = undefined;
}
function openComposer(): void {
  draftChannel.value = currentChannel.value;
  draftNotice.value = undefined;
  composerOpen.value = true;
}
function closeComposer(): void {
  composerOpen.value = false;
  clearDraft();
}
function onAddFiles(picked: File[]): void {
  const { accepted, notice } = admitFiles(picked, draftAttachments.value.length);
  draftNotice.value = notice;
  for (const f of accepted) {
    const key = `draft:${++draftSeq}`;
    const url = URL.createObjectURL(f);
    draftUrls.set(key, url);
    draftFileByKey.set(key, f);
    draftAttachments.value = [
      ...draftAttachments.value,
      { key, kind: attachmentKind(f.type), src: url, name: f.name, size: f.size },
    ];
  }
  draftFiles.value = draftAttachments.value
    .map((a) => draftFileByKey.get(a.key))
    .filter((f): f is File => f !== undefined);
}
function onAttachmentsUpdate(next: AttachItem[]): void {
  const keep = new Set(next.map((a) => a.key));
  for (const [k, u] of [...draftUrls.entries()]) {
    if (!keep.has(k)) {
      URL.revokeObjectURL(u);
      draftUrls.delete(k);
      draftFileByKey.delete(k);
    }
  }
  draftAttachments.value = next;
  draftFiles.value = next.map((a) => draftFileByKey.get(a.key)).filter((f): f is File => f !== undefined);
}
async function onPublishPost(): Promise<void> {
  if (draftBusy.value) return;
  draftBusy.value = true;
  draftNotice.value = undefined;
  try {
    const dto = await draftToDto({
      body: draftBody.value,
      files: draftFiles.value,
      channel: draftChannel.value,
      sensitive: draftSensitive.value,
      agreed: draftAgreed.value,
    });
    await api.value.publishPost(dto);
    closeComposer();
    await reload();
  } catch (err) {
    draftNotice.value = toChannelError(err);
  } finally {
    draftBusy.value = false;
  }
}
onBeforeUnmount(clearDraft);

const nav = useFeedNav({
  place: circle.place,
  myKey,
  unread: dm.unread,
  fresh: computed(() => act.fresh.value > 0),
  narrow,
  go: circle.go,
  visit: circle.visit,
  exit: () => emit('exit'),
  compose: openComposer,
  top: () => scrollTo({ top: 0, behavior: 'smooth' }),
});
useDockClaim(() => nav.showDock.value);
const inMessages = computed(() => circle.place.value.kind === 'inbox' || circle.place.value.kind === 'chat');
const remove = (p: Photo) => {
  openId.value = undefined;
  emit('remove', p);
};
const reloadAll = async () => {
  await Promise.all([reload(), circle.load(), dm.loadThreads(), act.load(), loadChannels()]);
};
void act.load();
void loadChannels();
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
      :posts="postsOf"
      :saved="savedItems"
      :srcs="srcs"
      @back="circle.leave"
      @select="openId = $event"
      @changed="circle.load"
      @message="circle.go({ kind: 'chat', key: $event })"
    />
    <template v-else>
      <BPageBar sticky quiet :title="t('feed.dock.feed')" :actions="nav.head.value" @select="nav.run" />
      <BChannelBar v-if="phase === 'ready'" v-model="currentChannel" :channels="channels" @manage="channelSheet = true" />
      <BEmpty v-if="phase === 'loading'" icon="photos">{{ t('gallery.shelf.loading') }}</BEmpty>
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
        v-model:saved="saves.of(p.id).saved"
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
    </template>
    <Transition name="v-sheet">
      <BModalSheet v-if="composerOpen" wide :title="t('feed.post.compose')" :close-label="t('viewer.close.label')" @close="closeComposer">
        <BPostComposer
          v-model:body="draftBody"
          :attachments="draftAttachments"
          @update:attachments="onAttachmentsUpdate"
          v-model:channel="draftChannel"
          v-model:sensitive="draftSensitive"
          v-model:agreed="draftAgreed"
          :channels="channels"
          :text-max="POST_TEXT_MAX"
          :attach-max="POST_ATTACH_MAX"
          :busy="draftBusy"
          :notice="draftNotice"
          @add="onAddFiles"
          @publish="onPublishPost"
        />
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
          :busy="channelBusy"
          :error="channelError"
          @create="onCreateChannel"
          @update="onUpdateChannel"
          @remove="onRemoveChannel"
          @reorder="onReorderChannels"
        />
      </BModalSheet>
    </Transition>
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
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
.dock{position:fixed;left:16px;right:16px;bottom:calc(14px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:25}
</style>
