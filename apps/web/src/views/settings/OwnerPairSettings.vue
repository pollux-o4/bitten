<script setup lang="ts">
import type { RemoteDto } from '@bitten/contracts';
import { BInvite, BPressButton, BTile, t } from '@bitten/ui';
import { computed, onMounted, ref } from 'vue';
import { api } from '../../lib/api';
import { copyText } from '../../lib/clipboard';
import { inviteOrigin, ownerPairApi, pairUrl } from '../../lib/share-api';
import { qrModules } from '../../lib/share-invite';

/** SHARE-016 내 폰 연결: 이 PC 화면에서만 QR 한 장(2분·1회). 밖에서 본 방장 화면에는 그리지 않는다. */
const remote = ref<RemoteDto>();
const url = ref<string>();
const busy = ref(false);
const failed = ref(false);
const relay = computed(() => (remote.value?.url ? undefined : remote.value?.relay));
const origin = computed(() => relay.value?.url ?? inviteOrigin(remote.value?.url));
const items = computed(() =>
  url.value
    ? [
        {
          id: 'pair',
          label: t('owner.pair.step'),
          note: t('owner.pair.note'),
          url: url.value,
          modules: qrModules(url.value),
        },
      ]
    : [],
);
onMounted(async () => {
  remote.value = await api.remote().catch(() => undefined);
});
async function make() {
  if (!origin.value) return;
  busy.value = true;
  failed.value = false;
  try {
    url.value = pairUrl((await ownerPairApi.issue()).code, origin.value, relay.value?.key);
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <BTile :span="4" :label="t('owner.pair.title')">
    <p v-if="!origin" class="b-meta">{{ t('share.panel.noServe') }}</p>
    <template v-else>
      <BInvite v-if="items.length" :items="items" @copy="(s) => void copyText(s)" @copy-all="url && void copyText(url)" />
      <p v-if="failed" class="b-err">{{ t('owner.pair.failed') }}</p>
      <BPressButton variant="secondary" type="button" :loading="busy" @click="make">{{ t('owner.pair.make') }}</BPressButton>
    </template>
  </BTile>
</template>
