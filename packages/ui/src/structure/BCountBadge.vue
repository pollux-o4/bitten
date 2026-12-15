<script setup lang="ts">
/**
 * Structure: 아이콘 모서리의 새 소식 표시(SSoT). count > 0이면 수(99 넘으면 99+), 아니면 dot이면 점, 둘 다 없으면 안 그린다.
 * 읽어 줄 말은 부르는 쪽 버튼 이름이 맡는다(aria-hidden).
 */
defineProps<{ count?: number | undefined; dot?: boolean | undefined }>();
</script>
<template>
  <span v-if="count" class="badge" aria-hidden="true">{{ count > 99 ? '99+' : count }}</span>
  <span v-else-if="dot" class="dot" aria-hidden="true" />
</template>
<style scoped>
.badge,.dot{position:absolute;box-shadow:0 0 0 2px var(--canvas);background:var(--danger);pointer-events:none}
.badge{top:-6px;left:calc(100% - 8px);min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:var(--r-pill);color:var(--on-tint);font-size:var(--fs-caption);font-weight:650;line-height:18px;text-align:center;font-variant-numeric:tabular-nums}
.dot{top:-1px;right:-1px;width:8px;height:8px;border-radius:50%}
</style>
