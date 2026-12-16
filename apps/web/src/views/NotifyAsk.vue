<script setup lang="ts">
// NOTI-002 2: 진입 지점의 앱 안 질문. 「알림 받기」는 그 손짓 안에서 바로 브라우저 권한 창을 연다.
import { BPromptCard, t } from '@bitten/ui';
import { computed } from 'vue';
import { useNotify } from '../lib/notify/app';

const n = useNotify();
// 문구 키는 글자 그대로(UI-005 사용 검사).
const COPY = {
  generate: () => ({ title: t('notify.ask.generateTitle'), note: t('notify.ask.generateBody') }),
  feed: () => ({ title: t('notify.ask.feedTitle'), note: t('notify.ask.feedBody') }),
  invite: () => ({ title: t('notify.ask.inviteTitle'), note: t('notify.ask.inviteBody') }),
} as const;
const copy = computed(() => (n.prompt.value ? COPY[n.prompt.value]() : undefined));
</script>
<template>
  <Transition name="v-rise">
    <BPromptCard v-if="copy" icon="bell" :title="copy.title" :note="copy.note" :yes="t('notify.ask.yes')" :later="t('notify.ask.later')" @yes="n.accept" @later="n.later" />
  </Transition>
</template>
