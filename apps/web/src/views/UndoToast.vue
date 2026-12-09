<script setup lang="ts">
// GAL-002: 휴지통으로 보낸 직후의 되돌리기 토스트. 앱 셸이 띄우고, 손이 닿아 있는 동안은 사라지지 않는다.
import { BToast, t } from '@bitten/ui';

defineProps<{ message: string }>();
const emit = defineEmits<{ undo: []; pause: []; resume: [] }>();
</script>

<template>
  <BToast class="toast" :message="message" :action="t('app.toast.undo')" @action="emit('undo')"
    @pointerenter="emit('pause')" @pointerleave="emit('resume')" @focusin="emit('pause')" @focusout="emit('resume')" />
</template>

<style scoped>
.toast{position:fixed;left:16px;right:16px;bottom:calc(92px + env(safe-area-inset-bottom));z-index:6}
</style>
