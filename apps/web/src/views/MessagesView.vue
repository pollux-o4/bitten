<script setup lang="ts">
import { MESSAGE_MAX } from '@bitten/contracts';
import { BAvatarRing, BChat, BEmpty, BError, BIcon, BPressButton, BThreadList, t } from '@bitten/ui';

/**
 * SHARE-011 메시지: 대화 목록과 한 사람 대화. 데이터·주소는 FeedView(useCircle·useMessages)가 쥐고 여기는 그리기만.
 * chat이 있으면 대화, 없으면 목록. 머리의 사람을 누르면 그 프로필로.
 */
defineProps<{
  threads: readonly {
    key: string;
    name: string;
    src?: string | undefined;
    last: string;
    when: string;
    unread: number;
  }[];
  chat?: { key: string; name: string; src?: string | undefined } | undefined;
  messages: readonly { id: string; text: string; when: string; mine: boolean }[];
  busy?: boolean;
  error?: string;
}>();
const emit = defineEmits<{ back: []; open: [key: string]; profile: [key: string]; send: [text: string] }>();
</script>
<template>
  <section class="messages" :aria-label="chat?.name ?? t('dm.inbox.open')">
    <nav class="top">
      <BPressButton variant="plain" shape="round" :label="t('dm.nav.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
      <BPressButton v-if="chat" variant="plain" class="who" @click="emit('profile', chat.key)">
        <BAvatarRing :name="chat.name" :src="chat.src" ring="none" size="sm" />
        <span class="title">{{ chat.name }}</span>
      </BPressButton>
      <span v-else class="title">{{ t('dm.inbox.open') }}</span>
    </nav>
    <BChat v-if="chat" class="body" :messages="messages" :label="t('dm.chat.placeholder')" :send="t('dm.chat.send')" :max="MESSAGE_MAX" :busy="!!busy" @send="emit('send', $event)">
      <template #note>{{ t('dm.chat.note') }}</template>
    </BChat>
    <BThreadList v-else :threads="threads" @open="emit('open', $event)">
      <template #empty><BEmpty icon="send">{{ t('dm.inbox.empty') }}</BEmpty></template>
    </BThreadList>
    <BError :text="error ?? ''" />
  </section>
</template>
<style scoped>
.messages{display:flex;flex-direction:column;height:calc(100dvh - 120px);min-height:420px}
.top{display:flex;align-items:center;gap:4px;padding:4px 8px;min-width:0}
.who{min-height:0;min-width:0;flex:1;padding:4px 8px;border:0;gap:10px;justify-content:flex-start}
.title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650;font-size:var(--fs-title)}
.body{flex:1;min-height:0}
</style>
