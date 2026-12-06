<script setup lang="ts">
import './glass.css';
/** Surface: 썸네일 위 작은 라벨(영상 길이·날짜). */
</script>
<template><span class="gtag glass"><slot /></span></template>
<style scoped>
.gtag{position:absolute;left:10px;bottom:10px;border-radius:var(--r-pill);padding:4px 10px;font:600 var(--fs-caption) var(--font-sans)}
</style>
