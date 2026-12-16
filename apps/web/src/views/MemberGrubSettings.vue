<script setup lang="ts">
import { BActionRow, BGrub, BTile, BToggle, t } from '@bitten/ui';
import { computed } from 'vue';
import { useAssist } from '../lib/assist';

/** SHARE-001 13 참여자 쪽: 방장이 열었는지 보이고, 열렸으면 이 기기에서 단추를 켜고 끈다. 여는 권한은 방장만. */
const { state, shared, hidden } = useAssist();
const show = computed({ get: () => !hidden.value, set: (v: boolean) => (hidden.value = !v) });
const note = computed(() =>
  shared.value
    ? t('share.grub.mineOn', { model: state.brief?.model || t('settings.assist.anyModel') })
    : t('share.grub.mineClosed'),
);
</script>
<template>
  <BTile :span="4" :label="t('share.grub.mine')">
    <div class="grub">
      <BGrub :mood="shared ? (show ? 'idle' : 'sleep') : 'sleep'" :size="40" />
      <BActionRow class="grub__row" :title="t(shared ? 'share.grub.show' : 'share.grub.mineWait')" :note="note">
        <BToggle v-if="shared" v-model="show" :label="t('share.grub.show')" />
      </BActionRow>
    </div>
  </BTile>
</template>
<style scoped>
.grub{display:flex;align-items:center;gap:var(--gap-tile)}
.grub__row{flex:1;min-width:0}
</style>
