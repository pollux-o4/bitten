<script setup lang="ts">
import { BIcon, BPressButton, type IconName } from '@bitten/ui';
import { computed } from 'vue';
import { SCREEN, useMedia } from '../lib/media';
import { showsText } from '../lib/toolLabel';

/** 아이콘 + 이름 버튼. 좁은 화면의 보조 동작은 동그란 아이콘 버튼이 되고 이름은 읽기 프로그램이 읽는다(showsText). */
const props = withDefaults(
  defineProps<{
    icon: IconName;
    label: string;
    variant?: 'on-glass' | 'secondary' | 'primary';
    primary?: boolean;
    loading?: boolean;
    disabled?: boolean;
  }>(),
  {
    variant: 'on-glass',
  },
);
const emit = defineEmits<{ click: [] }>();
const compact = useMedia(SCREEN.compact);
const text = computed(() => showsText({ compact: compact.value, primary: props.primary }));
</script>
<template>
  <BPressButton :variant="variant" :shape="text ? 'pill' : 'round'" v-bind="text ? {} : { label }" :loading="loading" :disabled="disabled" @click="emit('click')">
    <BIcon :name="icon" :size="16" />{{ text ? label : '' }}
  </BPressButton>
</template>
