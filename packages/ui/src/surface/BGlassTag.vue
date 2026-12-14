<script setup lang="ts">
import './glass.css';
/** Surface: 썸네일 위 작은 라벨(영상 길이·날짜). */
</script>
<template><span class="gtag glass"><span class="gtag__text"><slot /></span></span></template>
<style scoped>
.gtag{position:absolute;left:10px;bottom:10px;border-radius:var(--r-pill);padding:4px 10px;font:600 var(--fs-caption) var(--font-sans);display:flex;max-width:calc(100% - 20px);box-sizing:border-box}
.gtag__text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
</style>
