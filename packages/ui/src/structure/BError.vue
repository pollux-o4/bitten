<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';

/** 동작 자리 바로 옆의 오류 한 줄. 문구가 없으면 아무것도 그리지 않는다. */
defineProps<{ text?: string | undefined }>();
</script>
<template>
  <Transition name="v-fold"><p v-if="text" class="b-err" role="alert"><BIcon name="alert" :size="16" />{{ text }}</p></Transition>
</template>
