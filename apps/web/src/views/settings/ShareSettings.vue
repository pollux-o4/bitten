<script setup lang="ts">
import type { CustomDto, GuestNodeState, RemoteDto, ShareStateDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, onMounted, ref, watch } from 'vue';
import { api } from '../../lib/api';
import { copyText } from '../../lib/clipboard';
import { inviteUrl, shareApi } from '../../lib/share-api';
import { loadTrust, saveTrust, type Trust } from '../../lib/share-reach';
import { notify } from '../../lib/toast';
import SharePanel from '../SharePanel.vue';

/** SHARE-001·002 설정 칸: SharePanel을 실제 host(/api/share·/api/remote)에 잇는다. 상태는 host가 정본. */
const state = ref<ShareStateDto>();
const customs = ref<CustomDto[]>([]);
const remote = ref<RemoteDto>();
const invite = ref<string>();
const guest = ref<GuestNodeState>();
const trust = ref<Trust | undefined>(loadTrust());
watch(trust, (v) => saveTrust(v));

async function reload(): Promise<void> {
  [state.value, customs.value, remote.value, guest.value] = await Promise.all([
    shareApi.state(),
    api.customs(),
    api.remote(),
    shareApi.guestNode().then((g) => g.state),
  ]);
}
onMounted(() => void reload().catch(() => undefined));

const failed = () => notify({ message: t('share.panel.failed') });
/** 제공자 동작은 모두 이 길: host에 바꾸고 → 정본(host)을 다시 읽는다. 실패는 알림 하나(Command). */
const act = (task: () => Promise<unknown>) => void task().then(reload).catch(failed);

const on = computed({ get: () => !!state.value?.enabled, set: (v) => act(() => shareApi.enable(v)) });
const workflows = computed(() =>
  customs.value.map((c) => ({ id: c.id, name: c.name, shared: !!state.value?.published.includes(c.id) })),
);
const members = computed(() => state.value?.members ?? []);

const publish = (id: string, shared: boolean) =>
  act(() => shareApi.publish([...(state.value?.published ?? []).filter((p) => p !== id), ...(shared ? [id] : [])]));
const pause = (id: string, paused: boolean) => act(() => shareApi.pause(id, paused));
const remove = (id: string) => act(() => shareApi.kick(id));
const setGuest = (v: boolean) => act(() => shareApi.setGuestNode(v));
async function makeInvite(): Promise<void> {
  try {
    invite.value = inviteUrl((await shareApi.invite()).code, remote.value?.url ?? location.origin);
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
    :guest="guest"
    @publish="publish"
    @invite="makeInvite"
    @copy="copy"
    @pause="pause"
    @remove="remove"
    @guest="setGuest"
  />
</template>
