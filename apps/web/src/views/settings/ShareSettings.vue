<script setup lang="ts">
import type { CustomDto, RemoteDto, ShareStateDto } from '@bitten/contracts';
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
const trust = ref<Trust | undefined>(loadTrust());
watch(trust, (v) => saveTrust(v));

async function reload(): Promise<void> {
  [state.value, customs.value, remote.value] = await Promise.all([shareApi.state(), api.customs(), api.remote()]);
}
onMounted(() => void reload().catch(() => undefined));

const on = computed({
  get: () => !!state.value?.enabled,
  set: (v) => void shareApi.enable(v).then(reload, failed),
});
const workflows = computed(() =>
  customs.value.map((c) => ({ id: c.id, name: c.name, shared: !!state.value?.published.includes(c.id) })),
);
const members = computed(() => state.value?.members ?? []);
const failed = () => notify({ message: t('share.panel.failed') });

function publish(id: string, shared: boolean): void {
  const now = new Set(state.value?.published);
  if (shared) now.add(id);
  else now.delete(id);
  void shareApi.publish([...now]).then(reload, failed);
}
async function makeInvite(): Promise<void> {
  try {
    invite.value = inviteUrl((await shareApi.invite()).code, remote.value?.url ?? location.origin);
  } catch {
    failed();
  }
}
const copy = (text: string) => void copyText(text);
const pause = (id: string, paused: boolean) => void shareApi.pause(id, paused).then(reload, failed);
const remove = (id: string) => void shareApi.kick(id).then(reload, failed);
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
    @publish="publish"
    @invite="makeInvite"
    @copy="copy"
    @pause="pause"
    @remove="remove"
  />
</template>
