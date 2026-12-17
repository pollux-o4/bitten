<script setup lang="ts">
// GAL-002 · NOTI-002 7: 앱 셸의 결과 토스트(되돌리기·알림 보기). 손이 닿아 있는 동안은 사라지지 않는다.
import { BToast } from '@bitten/ui';
import { type Toast, toastAction } from '../lib/toast';

// 동작이 없는 결과(영구 삭제)는 알리기만 하고 단추를 두지 않는다.
const props = defineProps<{ toast: Toast }>();
const emit = defineEmits<{ act: []; pause: []; resume: [] }>();
const button = (): { action: string } | Record<string, never> => {
  const label = toastAction(props.toast)?.label;
  return label ? { action: label } : {};
};
</script>

<template>
  <BToast class="toast" :message="toast.message" v-bind="button()" @action="emit('act')"
    @pointerenter="emit('pause')" @pointerleave="emit('resume')" @focusin="emit('pause')" @focusout="emit('resume')" />
</template>

<style scoped>
/* 떠 있는 바텀시트·뷰어(20) 위, 모달 막(30) 아래: 시트가 깔린 화면에서도 되돌리기가 보인다. */
.toast{position:fixed;left:calc(16px + var(--side-w));right:16px;bottom:var(--dock);z-index:21}
/* 휴대폰: 같은 높이의 도우미 단추와 겹치지 않게 그 폭만큼 비운다. */
@media (max-width:767px){.toast{right:calc(16px + var(--fab-clear))}}
/* 뷰어 위에서는 아래 정보 시트·버튼을 가리지 않게 위쪽(닫기 줄 아래)에 뜬다. */
.toast:where(main:has(.viewer) *){top:calc(60px + env(safe-area-inset-top));bottom:auto;left:16px;right:16px}
</style>
