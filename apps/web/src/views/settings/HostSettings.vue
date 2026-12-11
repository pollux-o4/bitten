<script setup lang="ts">
import { BDisclosure, BPressButton, BTile, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { DEFAULT_HOST, getActiveHostId, type HostProfile, loadHosts, saveHosts } from '../../lib/hosts';
import { useBitten } from '../../lib/store';
import ConnectionForm from './ConnectionForm.vue';
import ConnectionRow from './ConnectionRow.vue';
import RowActions from './RowActions.vue';

/** HOST-001: 접속할 bitten host 고르기 · 추가와 편집 · 끊겼을 때 다시 연결. */
const emit = defineEmits<{ connected: [] }>();
const { state, selectHost, reconnect } = useBitten();
const currentOrigin = typeof location !== 'undefined' ? location.origin : '';

const hosts = ref<HostProfile[]>(loadHosts());
const activeId = ref(getActiveHostId());
const form = ref<Partial<HostProfile>>();
const save = (next: HostProfile[]) => {
  saveHosts(next);
  hosts.value = loadHosts();
};

const connecting = ref(false);
/** 연결을 바꾸는 동작은 늘 같은 순서: 진행 표시 → 동작 → 다시 읽기. */
async function connect(fn: () => Promise<unknown>) {
  connecting.value = true;
  try {
    await fn();
    emit('connected');
  } finally {
    connecting.value = false;
  }
}
async function choose(id: string) {
  if (activeId.value === id) return;
  activeId.value = id;
  await connect(() => selectHost(id));
}
const newId = () => globalThis.crypto?.randomUUID?.() ?? `host-${Date.now()}`;
async function submit(value: { name: string; url: string }) {
  const id = form.value?.id;
  save(
    id ? hosts.value.map((h) => (h.id === id ? { ...h, ...value } : h)) : [...hosts.value, { id: newId(), ...value }],
  );
  form.value = undefined;
  if (id && id === activeId.value) await connect(() => selectHost(id));
}
async function remove(id: string) {
  if (form.value?.id === id) form.value = undefined;
  save(hosts.value.filter((h) => h.id !== id));
  if (activeId.value !== id) return;
  activeId.value = getActiveHostId();
  await connect(() => selectHost(activeId.value));
}

/** 목록 펼침: 손대기 전에는 필요할 때(끊김·여러 대·편집 중)만 펼친다. */
const toggled = ref<boolean>();
const open = computed({
  get: () => toggled.value ?? (state.offline || hosts.value.length > 1 || Boolean(form.value)),
  set: (v: boolean) => (toggled.value = v),
});
const title = computed(() =>
  state.offline
    ? t('settings.host.selectOther')
    : t('settings.host.currentConnection', {
        name: hosts.value.find((h) => h.id === activeId.value)?.name ?? t('settings.host.currentServer'),
      }),
);
const texts = {
  name: t('settings.host.nameLabel'),
  namePlaceholder: t('settings.host.namePlaceholder'),
  nameRequired: t('settings.host.nameRequired'),
  url: t('settings.host.urlLabel'),
  urlPlaceholder: 'http://100.x.x.x:7860',
  urlInvalid: t('settings.host.urlInvalid'),
};
</script>
<template>
  <BTile :span="4" :label="state.offline ? t('settings.host.offlineLabel') : t('settings.host.otherDeviceLabel')">
    <template v-if="state.offline">
      <div class="host-row">
        <span class="host-status">{{ t('settings.host.offlineStatus') }}</span>
        <BPressButton variant="secondary" :loading="connecting" @click="connect(reconnect)">{{ t('settings.action.reconnect') }}</BPressButton>
      </div>
      <p class="note">{{ t('settings.host.offlineHint', { reason: state.offlineReason || t('settings.host.noResponse') }) }}</p>
    </template>

    <BDisclosure v-model:open="open" class="host-fold" :title="title">
      <ul class="list">
        <ConnectionRow v-for="h in hosts" :key="h.id" :url="h.url || currentOrigin">
          <template #lead>
            <BPressButton :variant="h.id === activeId ? 'primary' : 'secondary'" :aria-pressed="h.id === activeId" type="button" @click="choose(h.id)">{{ h.name }}</BPressButton>
          </template>
          <RowActions v-if="h.id !== DEFAULT_HOST.id" @edit="form = { ...h }" @remove="remove(h.id)" />
        </ConnectionRow>
      </ul>
      <ConnectionForm v-if="form" :key="form.id ?? 'new'" :name="form.name" :url="form.url" :texts="texts" :submit="t('settings.action.save')" @submit="submit" @cancel="form = undefined" />
      <div v-else class="b-row add-row">
        <BPressButton variant="secondary" type="button" @click="form = {}">{{ t('settings.host.add') }}</BPressButton>
      </div>
    </BDisclosure>
  </BTile>
</template>
<style scoped>
.host-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:8px}
.host-status{min-width:0;font-size:var(--fs-body);font-weight:600;color:var(--danger)}
.host-fold{margin:10px -4px 0}
.list{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:8px}
.add-row{margin-top:12px}
</style>
