<script setup lang="ts">
import BChip from '../control/BChip.vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import type { ChannelItem } from './post';

/** Structure: 피드 머리 채널 거르기(SHARE-013 14). 「전체」(undefined)가 기본, 넘치면 옆으로 민다. 끝의 단추로 채널 관리. */
defineProps<{ channels: readonly ChannelItem[] }>();
const current = defineModel<string | undefined>({ default: undefined });
const emit = defineEmits<{ manage: [] }>();
</script>
<template>
  <div class="bar" role="group" :aria-label="t('feed.channel.label')">
    <div class="scroll b-scroll-x">
      <BChip :pressed="current === undefined" @toggle="current = undefined">{{ t('feed.channel.all') }}</BChip>
      <BChip v-for="c in channels" :key="c.id" class="c" :pressed="current === c.id" :title="c.name" @toggle="current = c.id">#{{ c.name }}</BChip>
    </div>
    <BPressButton variant="plain" shape="round" class="manage" :label="t('feed.channel.manage')" @click="emit('manage')"><BIcon name="settings" :size="18" /></BPressButton>
    <slot name="end" />
  </div>
</template>
<style scoped>
.bar{display:flex;align-items:center;gap:2px;min-width:0}
.scroll{flex:1;min-width:0;display:flex;gap:8px;overflow-x:auto;padding:6px 12px;scrollbar-width:none;scroll-padding-inline:12px;mask-image:linear-gradient(90deg,#000 calc(100% - 24px),transparent)}
.scroll::-webkit-scrollbar{display:none}
.scroll > *{flex:none}
.c{max-width:14em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:inline-block;line-height:calc(var(--touch) - 12px)}
.manage{flex:none}
</style>
