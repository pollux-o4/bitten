<script setup lang="ts">
import { BListGroup, BListRow, t } from '@bitten/ui';
import type { Trust } from '../lib/share-reach';
import { TRUSTS } from '../lib/share-reach';

/** SHARE-002: 누구와 쓰는지 고르기. 고른 뒤 단계 안내는 SharePanel의 체크리스트가 그린다. */
const trust = defineModel<Trust | undefined>('trust', { required: true });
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
</template>
<style scoped>
.reach__why{margin:var(--gap-tile) 0 0;color:var(--ink-muted)}
</style>
