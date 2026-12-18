<script setup lang="ts">
import type {
  CustomDto,
  MemberBlock,
  MemberQuotaDto,
  RemoteDto,
  ShareInviteCreateDto,
  ShareStateDto,
} from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, onMounted, ref, watch } from 'vue';
import { api } from '../../lib/api';
import { copyText } from '../../lib/clipboard';
import { warmOwnerDm } from '../../lib/dm-device';
import { useRouteItem } from '../../lib/nav';
import { inviteOrigin, inviteUrl, shareApi } from '../../lib/share-api';
import { loadTrust, saveTrust, type Trust } from '../../lib/share-reach';
import { tagSavedMessage } from '../../lib/share-tag';
import { notify } from '../../lib/toast';
import SharePanel from '../SharePanel.vue';

/** SHARE-001·002 설정 칸: SharePanel을 실제 host(/api/share·/api/remote)에 잇는다. 상태는 host가 정본. */
const state = ref<ShareStateDto>();
const customs = ref<CustomDto[]>([]);
const remote = ref<RemoteDto>();
/** 방장 도우미가 켜져 있는가(친구도 Grub 쓰기 스위치를 막는 근거). 못 읽으면 꺼짐. */
const assistReady = ref(false);
const invite = ref<string>();
const trust = ref<Trust | undefined>(loadTrust());
watch(trust, (v) => saveTrust(v));

async function reload(): Promise<void> {
  [state.value, customs.value, remote.value, assistReady.value] = await Promise.all([
    shareApi.state(),
    api.customs(),
    api.remote(),
    api.assist().then(
      (a) => a.enabled,
      () => false,
    ),
  ]);
}
onMounted(() => void reload().catch(() => undefined));

/** 믿음 수준이나 이 PC 주소가 바뀌면 만들어 둔 링크는 더 이상 맞지 않아 버린다. */
const origin = computed(() => inviteOrigin(remote.value?.url));
watch([trust, origin], () => {
  invite.value = undefined;
});

const failed = () => notify({ message: t('share.panel.failed') });
/** 제공자 동작은 모두 이 길: host에 바꾸고 → 정본(host)을 다시 읽는다. 실패는 알림 하나(Command). */
const act = (task: () => Promise<unknown>) => void task().then(reload).catch(failed);

const on = computed({
  get: () => !!state.value?.enabled,
  set: (v) =>
    act(async () => {
      await shareApi.enable(v);
      // SHARE-011 6: 켜는 순간 방장 메시지 열쇠도 등록(참여자가 먼저 보낼 수 있게).
      if (v) await warmOwnerDm();
    }),
});
/** 워크플로마다 친구 실행을 막는 까닭(host 판정, ADR-0034). 못 읽은 워크플로는 모른다로 두어 막지 않는다. */
const blocks = ref<Record<string, MemberBlock | undefined>>({});
watch(customs, async (list) => {
  const read = await Promise.all(
    [...new Set(list.map((c) => c.workflow))].map(
      async (w) => [w, (await api.workflow(w).catch(() => undefined))?.memberBlock] as const,
    ),
  );
  blocks.value = Object.fromEntries(read);
});
const workflows = computed(() =>
  customs.value.map((c) => ({
    id: c.id,
    name: c.name,
    shared: !!state.value?.published.includes(c.id),
    block: blocks.value[c.workflow],
  })),
);
const members = computed(() => state.value?.members ?? []);

const publish = (id: string, shared: boolean) =>
  act(() => shareApi.publish([...(state.value?.published ?? []).filter((p) => p !== id), ...(shared ? [id] : [])]));
const pause = (id: string, paused: boolean) => act(() => shareApi.pause(id, paused));
const setQuota = (id: string, quota: MemberQuotaDto) => act(() => shareApi.setQuota(id, quota));
const remove = (id: string) => act(() => shareApi.kick(id));
const setTag = (tag: string) =>
  act(async () => {
    await shareApi.setTag(tag);
    notify({ message: tagSavedMessage(tag) });
  });
const setDeviceLink = (url: string) => act(() => shareApi.setDeviceLink(url));
const settings = useRouteItem('settings');
const setMemberAssist = (on: boolean) => act(() => shareApi.setMemberAssist(on));
const setMemberAssistOf = (id: string, on: boolean) => act(() => shareApi.setMemberAssistOf(id, on));
async function makeInvite(opts?: ShareInviteCreateDto): Promise<void> {
  if (!origin.value) {
    notify({ message: t('share.panel.noServe') });
    return;
  }
  const at = origin.value;
  try {
    invite.value = inviteUrl((await shareApi.invite(opts)).code, at);
  } catch {
    failed();
  }
}
const copy = (text: string) => void copyText(text);
</script>
<template>
  <SharePanel
    v-if="state"
    v-model:on="on"
    v-model:trust="trust"
    :workflows="workflows"
    :members="members"
    :invite="invite"
    :ip="remote?.ip"
    :tag="state.tag"
    :port="remote?.port"
    :device-link="state.deviceLink"
    :member-assist="state.memberAssist"
    :assist-ready="assistReady"
    @publish="publish"
    @invite="makeInvite"
    @copy="copy"
    @pause="pause"
    @quota="setQuota"
    @remove="remove"
    @tag="setTag"
    @device-link="setDeviceLink"
    @member-assist="setMemberAssist"
    @member-assist-of="setMemberAssistOf"
    @open-assist="settings.open('assist')"
  />
</template>
