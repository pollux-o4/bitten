<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

/** Control: BMenu의 한 줄. 이름이 먼저, 아이콘은 오른쪽(iOS 메뉴 차례). 링크면 href. */
defineProps<{ icon: IconName; label: string; href?: string; download?: string; danger?: boolean }>();
defineEmits<{ click: [] }>();
</script>
<template>
  <a v-if="href" class="mi" role="menuitem" :href="href" :download="download" @click="$emit('click')"><span>{{ label }}</span><BIcon :name="icon" :size="18" /></a>
  <button v-else type="button" class="mi" :class="{ danger }" role="menuitem" @click="$emit('click')"><span>{{ label }}</span><BIcon :name="icon" :size="18" /></button>
</template>
<style scoped>
.mi{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;min-height:var(--touch);padding:0 14px;border:0;background:none;color:var(--ink);font:500 var(--fs-body) var(--font-sans);text-decoration:none;text-align:left;cursor:pointer;border-radius:calc(var(--r-control) - 4px)}
.mi+.mi{box-shadow:0 -1px 0 color-mix(in srgb,var(--ink) 10%,transparent)}
@media (hover:hover) and (pointer:fine){.mi:hover{background:color-mix(in srgb,var(--ink) 8%,transparent)}}
.mi:active{background:color-mix(in srgb,var(--ink) 12%,transparent)}
.mi:focus-visible{outline-offset:-2px}
.danger{color:var(--danger)}
</style>
