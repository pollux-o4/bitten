<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

/** Structure: BListGroup 안의 한 행. 아이콘 · 제목 · 보조 줄 · 다음 화면 표시. 누르면 select. #actions는 행 끝에 나란히 두는 버튼(행 누름과 별개). 구분선은 글자 시작점부터 들여 긋는다. */
defineProps<{ title: string; meta?: string; icon?: IconName }>();
defineEmits<{ select: [] }>();
</script>
<template>
  <li class="lr">
    <button type="button" class="lr__btn" @click="$emit('select')">
      <span v-if="icon" class="lr__glyph"><BIcon :name="icon" :size="20" /></span>
      <span class="lr__text">
        <b class="lr__title" :title="title">{{ title }}</b>
        <span v-if="meta" class="lr__meta">{{ meta }}</span>
      </span>
      <BIcon class="lr__go" name="chevron" :size="16" />
    </button>
    <div v-if="$slots.actions" class="lr__actions"><slot name="actions" /></div>
  </li>
</template>
<style scoped>
.lr{position:relative;display:flex;align-items:center}
.lr__actions{flex:none;padding-right:8px}
.lr+.lr::before{content:'';position:absolute;top:0;right:0;left:calc(var(--pad-tile) + var(--glyph, 36px) + var(--glyph-gap, 14px));border-top:1px solid var(--tile-edge)}
.lr__btn{display:flex;align-items:center;gap:var(--glyph-gap, 14px);flex:1;min-width:0;min-height:var(--touch);padding:10px var(--pad-tile);border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background var(--dur-fast) ease}
.lr__btn:active{background:color-mix(in srgb,var(--ink) 8%,transparent)}
.lr__btn:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
.lr__glyph{flex:none;display:grid;place-items:center;width:var(--glyph, 36px);height:var(--glyph, 36px);border-radius:10px;background:var(--canvas);border:1px solid var(--tile-edge);color:var(--ink-muted)}
.lr__text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.lr__title{font-size:var(--fs-body);font-weight:600;letter-spacing:var(--track-tight);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lr__meta{font-size:var(--fs-footnote);color:var(--ink-muted)}
.lr__go{color:var(--ink-muted);opacity:.6;transition:transform var(--dur-fast) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}
/* 마우스 올림은 포인터 기기에서만(UI-006 규칙 7). */
@media (hover:hover){.lr__btn:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}.lr__btn:hover .lr__glyph{color:var(--tint-ink)}.lr__btn:hover .lr__go{transform:translateX(2px);opacity:1}}
</style>
