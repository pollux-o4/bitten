<script setup lang="ts">
import type { AttachItem } from '../post';

/** AttachmentView 전략: 이미지. */
defineProps<{ item: AttachItem }>();
</script>
<template><img class="img" :src="item.src" :alt="item.name ?? ''" draggable="false" loading="lazy" decoding="async" /></template>
<style scoped>
.img{width:100%;height:100%;object-fit:cover;display:block}
</style>
