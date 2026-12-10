<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';

/**
 * Structure: 펼침 제목 + 본문(폼 안의 접는 구획). color가 있으면 제목 앞 색 표식과 본문 왼쪽 선을 그 색으로 칠한다
 * (예: ComfyUI 묶음 색). 펼침 상태는 부모가 v-model:open으로 가진다.
 */
defineProps<{ title: string; count?: number; color?: string | undefined }>();
const open = defineModel<boolean>('open', { default: false });
</script>
<template>
  <section class="dc" :style="color ? { '--dc-color': color } : undefined">
    <h3 class="dc__head">
      <button type="button" class="dc__title" :aria-expanded="open" @click="open = !open">
        <BIcon name="chevron" :size="14" class="dc__chev" />
        <i v-if="color" class="dc__swatch" aria-hidden="true" />
        <span class="dc__name">{{ title }}</span>
        <span v-if="count !== undefined" class="dc__count">{{ count }}</span>
      </button>
    </h3>
    <Transition name="v-fold"><div v-if="open" class="dc__body"><slot /></div></Transition>
  </section>
</template>
<style scoped>
.dc{--dc-color:var(--tile-edge);display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0}
.dc__head{margin:0;font:inherit}
.dc__title{display:flex;align-items:center;gap:8px;width:100%;min-height:var(--touch);padding:0 4px;border:0;background:none;font:inherit;font-weight:600;color:var(--ink);text-align:left;cursor:pointer}
.dc__title:focus-visible{outline:2px solid var(--tint);outline-offset:2px;border-radius:6px}
.dc__chev{flex:none;color:var(--ink-muted);transition:transform var(--dur-fast) var(--ease-out)}
.dc__title[aria-expanded='true'] .dc__chev{transform:rotate(90deg)}
.dc__swatch{flex:none;width:12px;height:12px;border-radius:3px;background:var(--dc-color)}
.dc__name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc__count{margin-left:auto;font-size:var(--fs-caption);font-weight:500;color:var(--ink-muted);font-variant-numeric:tabular-nums}
.dc__body{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:0 4px}
/* 색 선은 ComfyUI 묶음 색이 있을 때만(정보). 색 없는 구획에 회색 선은 소음. */
.dc[style] > .dc__body{padding-left:12px;box-shadow:inset 1px 0 0 var(--dc-color)}
</style>
