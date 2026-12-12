<script setup lang="ts">
import { BActionRow, BListGroup, BListRow, BPressButton, t } from '@bitten/ui';
import type { Reach, Trust } from '../lib/share-reach';
import { TRUSTS } from '../lib/share-reach';

/** SHARE-002: 누구와 쓰는지 고르기 → 그 수준의 Tailscale 준비 단계. 판정은 share-reach 표가 하고 여기는 그리기만. */
defineProps<{ reach: Reach }>();
const trust = defineModel<Trust | undefined>('trust', { required: true });
const emit = defineEmits<{ copy: [text: string] }>();
const NAME = { self: 'share.reach.self', close: 'share.reach.close', stranger: 'share.reach.stranger' } as const;
const NOTE = {
  self: 'share.reach.selfNote',
  close: 'share.reach.closeNote',
  stranger: 'share.reach.strangerNote',
} as const;
</script>
<template>
  <BListGroup :title="t('share.reach.title')" icon="person">
    <BListRow
      v-for="k in TRUSTS"
      :key="k.id"
      :title="t(k.name)"
      :meta="t(k.note)"
      :checked="trust === k.id"
      @select="trust = k.id"
    />
  </BListGroup>
  <p v-if="!trust" class="reach__why">{{ t('share.reach.why') }}</p>
  <ol v-if="reach.steps.length" class="reach__steps">
    <li v-for="s in reach.steps" :key="s">{{ t(s) }}</li>
  </ol>
  <BActionRow v-if="reach.acl" :title="t('share.reach.ruleTitle')" :note="t('share.reach.ruleNote')">
    <BPressButton variant="secondary" @click="emit('copy', reach.acl)">{{ t('share.reach.copyRule') }}</BPressButton>
  </BActionRow>
</template>
<style scoped>
.reach__why{margin:var(--gap-tile) 0 0;color:var(--ink-muted)}
.reach__steps{margin:var(--gap-tile) 0 0;padding-inline-start:1.4em;display:grid;gap:.4em}
</style>
