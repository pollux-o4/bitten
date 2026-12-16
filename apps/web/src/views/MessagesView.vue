<script setup lang="ts">
import { MESSAGE_MAX } from '@bitten/contracts';
import {
  BAvatarRing,
  BChat,
  BEmpty,
  BError,
  BModalSheet,
  BPressButton,
  BSearch,
  BThreadList,
  type NavItem,
  t,
} from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import FeedPage from './FeedPage.vue';
import UnlockKeyForm from './UnlockKeyForm.vue';

/** SHARE-011 */
const props = defineProps<{
  people: readonly { key: string; name: string; src?: string | undefined }[];
  threads: readonly {
    key: string;
    name: string;
    src?: string | undefined;
    last: string;
    when: string;
    unread: number;
  }[];
  chat?: { key: string; name: string; src?: string | undefined } | undefined;
  messages: readonly {
    id: string;
    text: string;
    when: string;
    mine: boolean;
    sealed?: boolean;
    day?: string;
    state?: 'sending' | 'failed';
  }[];
  busy?: boolean;
  error?: string;
  /** SHARE-011 6·7 */
  locked?: boolean;
  noKeys?: boolean;
  safety?: readonly string[];
  changed?: boolean;
}>();
const emit = defineEmits<{
  back: [];
  open: [key: string];
  profile: [key: string];
  send: [text: string];
  unlocked: [];
  retry: [id: string];
  discard: [id: string];
  accept: [];
}>();
const showSafety = ref(false);
const query = ref('');
const search = ref<HTMLElement>();
const rows = computed(() => {
  const q = query.value.trim().toLocaleLowerCase();
  const hit = (name: string) => !q || name.toLocaleLowerCase().includes(q);
  const talked = new Set(props.threads.map((th) => th.key));
  const fresh = props.people
    .filter((p) => !talked.has(p.key) && hit(p.name))
    .map((p) => ({ key: p.key, name: p.name, src: p.src, last: t('dm.inbox.start'), when: '', unread: 0 }));
  return [...props.threads.filter((th) => hit(th.name)), ...fresh];
});
const compose = () => {
  search.value?.querySelector('input')?.focus();
};
const actions = computed<NavItem[]>(() =>
  !props.chat
    ? [{ id: 'compose', label: t('dm.inbox.compose'), icon: 'edit' }]
    : props.noKeys
      ? []
      : [{ id: 'safety', label: t('dm.safety.open'), icon: 'lock' }],
);
const onAction = (id: string) => {
  if (id === 'compose') compose();
  else showSafety.value = true;
};
// 다른 대화로 옮기면 열린 안전 번호 시트를 닫는다(번호는 대화마다 다르다).
watch(
  () => props.chat?.key,
  () => {
    showSafety.value = false;
  },
);
const verify = () => {
  showSafety.value = false;
  emit('accept');
};
</script>
<template>
  <FeedPage :dock="!chat" :fill="!!chat" :label="chat?.name ?? t('dm.inbox.open')" :title="t('dm.inbox.open')" :back-label="t('dm.nav.back')" :actions="actions" @back="emit('back')" @select="onAction">
    <template v-if="chat" #title>
      <BPressButton variant="plain" class="who" @click="emit('profile', chat.key)">
        <BAvatarRing :name="chat.name" :src="chat.src" ring="none" size="sm" />
        <span class="title">{{ chat.name }}</span>
      </BPressButton>
    </template>
    <p v-if="chat && changed" class="warn" role="alert">
      <span>{{ t('dm.safety.changed') }}</span>
      <BPressButton variant="secondary" @click="showSafety = true">{{ t('dm.safety.open') }}</BPressButton>
    </p>
    <div v-if="chat && locked" class="warn locked">
      <p>{{ t('dm.chat.locked') }}</p>
      <UnlockKeyForm @unlocked="emit('unlocked')" />
    </div>
    <p v-else-if="chat && noKeys" class="warn">{{ t('dm.chat.cannotSend') }}</p>
    <BChat v-if="chat" class="body" :messages="messages" :label="t('dm.chat.placeholder')" :send="t('dm.chat.send')" :max="MESSAGE_MAX" :busy="!!locked" @send="emit('send', $event)" @retry="emit('retry', $event)" @discard="emit('discard', $event)">
      <template #note>{{ t('dm.chat.note') }}</template>
    </BChat>
    <template v-else>
      <div ref="search" class="find"><BSearch v-model="query" :label="t('dm.inbox.search')" :placeholder="t('dm.inbox.search')" /></div>
      <BThreadList :threads="rows" @open="emit('open', $event)">
        <template #empty><BEmpty icon="send">{{ t(query ? 'dm.inbox.none' : 'dm.inbox.empty') }}</BEmpty></template>
      </BThreadList>
    </template>
    <BError :text="error ?? ''" />
    <Teleport to="body">
    <Transition name="v-sheet">
      <BModalSheet v-if="showSafety" :title="t('dm.safety.open')" :close-label="t('dm.nav.back')" @close="showSafety = false">
        <div class="safety">
          <p class="digits">
            <span v-for="(g, i) in safety" :key="i">{{ g }}</span>
          </p>
          <p class="b-meta">{{ t('dm.safety.note') }}</p>
          <BPressButton variant="primary" @click="verify">{{ t('dm.safety.accept') }}</BPressButton>
        </div>
      </BModalSheet>
    </Transition>
    </Teleport>
  </FeedPage>
</template>
<style scoped>
.who{min-height:0;min-width:0;flex:1;padding:4px 8px;border:0;gap:10px;justify-content:flex-start}
.title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650;font-size:var(--fs-title)}
.body{flex:1;min-height:0}
.find{padding:4px 12px 8px}
.warn{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 12px 8px;padding:10px 12px;border-radius:var(--r-sheet);box-shadow:inset 0 0 0 1px var(--warning);color:var(--ink);font-size:var(--fs-caption);overflow-wrap:anywhere}
.locked{display:grid;justify-items:start}
.locked p{margin:0}
.safety{display:grid;gap:16px;padding:8px 4px 16px;justify-items:start}
.digits{display:grid;grid-template-columns:repeat(4,auto);gap:8px 18px;margin:0;font-variant-numeric:tabular-nums;font-size:var(--fs-title);letter-spacing:0.04em}
</style>
