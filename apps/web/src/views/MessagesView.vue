<script setup lang="ts">
import { MESSAGE_MAX } from '@bitten/contracts';
import {
  BAvatarRing,
  BChat,
  BEmpty,
  BError,
  BIcon,
  BModalSheet,
  BPressButton,
  BSearch,
  BThreadList,
  t,
} from '@bitten/ui';
import { computed, ref, watch } from 'vue';
import UnlockKeyForm from './UnlockKeyForm.vue';

/**
 * SHARE-011 메시지: 대화 목록과 한 사람 대화. 데이터·주소는 FeedView(useCircle·useMessages)가 쥐고 여기는 그리기만.
 * chat이 있으면 대화, 없으면 목록. 머리의 사람을 누르면 그 프로필로.
 */
const props = defineProps<{
  /** 서클 사람(나 빼고). 검색·새 메시지로 아직 대화가 없는 사람도 찾는다. */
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
  /** SHARE-011 6·7: 이 기기 열쇠가 잠김 · 상대 열쇠 없음 · 안전 번호 · 상대 열쇠 바뀜. */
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
// 목록 한 칸: 대화가 있는 사람 다음에 아직 대화 없는 사람을 「새 대화」로 늘 보인다(빈 받은편지함의 추천, Instagram). 검색은 둘 다 거른다.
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
  <!-- 전체 화면: 조상의 transform(쪽 전환)이 fixed를 가두지 않게 body로 옮긴다. -->
  <Teleport to="body">
  <section class="messages" :aria-label="chat?.name ?? t('dm.inbox.open')">
    <nav class="top">
      <BPressButton variant="plain" shape="round" :label="t('dm.nav.back')" @click="emit('back')"><BIcon name="back" /></BPressButton>
      <BPressButton v-if="chat" variant="plain" class="who" @click="emit('profile', chat.key)">
        <BAvatarRing :name="chat.name" :src="chat.src" ring="none" size="sm" />
        <span class="title">{{ chat.name }}</span>
      </BPressButton>
      <template v-else>
        <span class="title grow">{{ t('dm.inbox.open') }}</span>
        <BPressButton variant="plain" shape="round" :label="t('dm.inbox.compose')" @click="compose"><BIcon name="edit" /></BPressButton>
      </template>
      <BPressButton v-if="chat && !noKeys" variant="plain" shape="round" :label="t('dm.safety.open')" @click="showSafety = true"><BIcon name="lock" /></BPressButton>
    </nav>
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
  </section>
  </Teleport>
</template>
<style scoped>
/* 메신저 관례: 받은편지함·대화는 앱 머리·탭 막대 위를 덮는 전체 화면. 입력칸이 늘 화면 아래(키보드 위)에 붙는다. 넓은 화면은 옆 막대를 비운다. */
.messages{position:fixed;inset:0 0 0 var(--side-w);z-index:20;display:flex;flex-direction:column;background:var(--canvas);padding:env(safe-area-inset-top) 8px env(safe-area-inset-bottom)}
.top{display:flex;align-items:center;gap:4px;padding:4px 8px;min-width:0}
.who{min-height:0;min-width:0;flex:1;padding:4px 8px;border:0;gap:10px;justify-content:flex-start}
.title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650;font-size:var(--fs-title)}
.body{flex:1;min-height:0}
.grow{flex:1}
.find{padding:4px 12px 8px}
.warn{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 12px 8px;padding:10px 12px;border-radius:var(--r-sheet);box-shadow:inset 0 0 0 1px var(--warning);color:var(--ink);font-size:var(--fs-caption);overflow-wrap:anywhere}
.locked{display:grid;justify-items:start}
.locked p{margin:0}
.safety{display:grid;gap:16px;padding:8px 4px 16px;justify-items:start}
.digits{display:grid;grid-template-columns:repeat(4,auto);gap:8px 18px;margin:0;font-variant-numeric:tabular-nums;font-size:var(--fs-title);letter-spacing:0.04em}
</style>
