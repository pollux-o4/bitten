<script setup lang="ts">
/** 고르는 줄 한 꼴: 이름표는 다른 입력처럼 위(.b-label), 고르는 부품이 아래. 만들기 칸의 엔진·장수가 같은 꼴로 선다. */
defineProps<{ label: string }>();
</script>
<template>
  <div class="pick">
    <span class="b-label" aria-hidden="true">{{ label }}</span>
    <slot />
  </div>
</template>
<style scoped>
.pick{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0}
</style>
