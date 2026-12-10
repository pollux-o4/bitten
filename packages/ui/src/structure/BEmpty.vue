<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

/**
 * Structure: 보여 줄 것이 없을 때의 한 가지 모양. 아이콘 원·한 줄 제목(선택)·설명·행동(선택).
 * page는 남은 화면 가운데에 크게, inline은 목록 자리에 낮게 놓인다.
 */
withDefaults(defineProps<{ icon: IconName; title?: string | undefined; size?: 'page' | 'inline' }>(), {
  size: 'inline',
});
</script>
<template>
  <div class="empty" :class="size" role="status">
    <span class="empty__mark"><BIcon :name="icon" :size="size === 'page' ? 28 : 22" /></span>
    <b v-if="title" class="empty__title">{{ title }}</b>
    <p class="empty__text"><slot /></p>
    <div v-if="$slots.action" class="empty__act"><slot name="action" /></div>
  </div>
</template>
<style scoped>
.empty{display:grid;place-content:center;justify-items:center;gap:10px;text-align:center;padding:32px 20px;color:var(--ink-muted)}
.empty.page{gap:14px;min-height:min(56dvh,480px)}
.empty__mark{display:grid;place-items:center;width:48px;height:48px;border-radius:50%;background:color-mix(in srgb,var(--ink) 6%,transparent)}
.page .empty__mark{width:64px;height:64px}
.empty__title{color:var(--ink);font-size:var(--fs-body)}
.empty__text{margin:0;overflow-wrap:anywhere;max-width:44ch;font-size:var(--fs-footnote);line-height:1.5;text-wrap:balance}
.page .empty__text{font-size:var(--fs-body)}
.empty__act{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:4px}
</style>
