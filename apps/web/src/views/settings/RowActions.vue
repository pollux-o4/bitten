<script setup lang="ts">
import { BPressButton, t } from '@bitten/ui';
import { ref } from 'vue';

/** 줄 하나의 편집·삭제. 삭제는 같은 자리에서 한 번 더 확인한다. */
defineProps<{ busy?: boolean; removing?: boolean; removeLabel?: string }>();
const emit = defineEmits<{ edit: []; remove: [] }>();
const confirming = ref(false);
function remove() {
  confirming.value = false;
  emit('remove');
}
</script>
<template>
  <template v-if="confirming">
    <BPressButton variant="secondary" type="button" :disabled="busy" @click="confirming = false">{{ t('settings.action.cancel') }}</BPressButton>
    <BPressButton variant="danger" type="button" :disabled="busy" @click="remove">{{ t('settings.action.delete') }}</BPressButton>
  </template>
  <template v-else>
    <BPressButton variant="secondary" type="button" :disabled="busy" @click="emit('edit')">{{ t('settings.action.edit') }}</BPressButton>
    <BPressButton variant="plain" class="del" type="button" :loading="removing" :disabled="busy" :aria-label="removeLabel" @click="confirming = true">{{ t('settings.action.delete') }}</BPressButton>
  </template>
</template>
<style scoped>
/* 지우기는 편집과 같은 무게로 두지 않는다: 위험 색 글자 단추. */
.del{color:var(--danger)}
</style>
