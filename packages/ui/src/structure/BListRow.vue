<script setup lang="ts">
import { computed } from 'vue';
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

/** Structure: BListGroup 안의 한 행. 아이콘 · 제목 · 보조 줄 · 다음 화면 표시. 누르면 select. #actions는 행 끝에 나란히 두는 버튼(행 누름과 별개) — 있으면 다음 화면 표시를 숨긴다. checked를 주면 여러 개 고르기 행(체크 동그라미)이 된다. 구분선은 글자 시작점부터 들여 긋는다. */
const props = withDefaults(
  defineProps<{
    title: string;
    meta?: string;
    icon?: IconName;
    checked?: boolean | undefined;
    /** 보이되 누를 수 없는 행(까닭은 meta에). */
    disabled?: boolean;
    /** 다음 화면 표시 앞의 상태 꼬리표(예: 고정·나·친구). tone: quiet 테두리 · soft 옅은 강조 · solid 강조. */
    tag?: string | undefined;
    tagTone?: 'quiet' | 'soft' | 'solid';
  }>(),
  { checked: undefined },
);
defineEmits<{ select: [] }>();
const pick = computed(() => props.checked !== undefined);
</script>
<template>
  <li class="lr">
    <button type="button" class="lr__btn" :disabled="disabled" :aria-label="tag ? `${title}, ${tag}` : undefined" :role="pick ? 'checkbox' : undefined" :aria-checked="pick ? checked : undefined" @click="$emit('select')">
      <span v-if="icon" class="lr__glyph"><BIcon :name="icon" :size="20" /></span>
      <span class="lr__text">
        <b class="lr__title" :data-tip="title">{{ title }}</b>
        <span v-if="meta" class="lr__meta" :title="meta">{{ meta }}</span>
      </span>
      <span v-if="pick" class="lr__check" :class="{ on: checked }" aria-hidden="true"><BIcon v-if="checked" name="check" :size="16" class="b-ink" /></span>
      <span v-if="tag && !pick" class="lr__tag" :class="tagTone ?? 'quiet'">{{ tag }}</span>
      <BIcon v-if="!pick && !$slots.actions" class="lr__go" name="chevron" :size="16" />
    </button>
    <div v-if="$slots.actions" class="lr__actions"><slot name="actions" /></div>
  </li>
</template>
<style scoped>
.lr{position:relative;display:flex;align-items:center}
.lr__actions{flex:none;display:flex;gap:4px;padding-right:8px}
.lr+.lr::before{content:'';position:absolute;top:0;right:0;left:calc(var(--pad-tile) + var(--glyph, 36px) + var(--glyph-gap, 14px));border-top:1px solid var(--tile-edge)}
.lr__btn{display:flex;align-items:center;gap:var(--glyph-gap, 14px);flex:1;min-width:0;min-height:var(--touch);padding:10px var(--pad-tile);border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;transition:background var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out)}
.lr.v-tile-leave-active{position:absolute}
.lr__check{flex:none;margin-left:max(0px,12px - var(--glyph-gap, 14px));display:grid;place-items:center;width:24px;height:24px;box-sizing:border-box;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--ink) 30%,transparent);color:var(--on-tint);transition:background var(--dur-fast) ease,border-color var(--dur-fast) ease}
.lr__check.on{background:var(--tint);border-color:var(--tint)}
.lr__btn:disabled{cursor:default;opacity:.55}
.lr__btn:disabled:active{transform:none;background:none}
.lr__btn:active{transform:scale(.98);background:color-mix(in srgb,var(--ink) 8%,transparent)}
.lr__btn:focus-visible{outline:2px solid var(--tint);outline-offset:-2px}
.lr__glyph{flex:none;display:grid;place-items:center;width:var(--glyph, 36px);height:var(--glyph, 36px);border-radius:10px;background:var(--canvas);border:1px solid var(--tile-edge);color:var(--ink-muted)}
.lr__text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.lr__title{font-size:var(--fs-body);font-weight:600;letter-spacing:var(--track-tight);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* 부가 글줄은 두 줄까지: 긴 주소·모델 이름이 줄을 세로로 늘이지 않게(전체는 data-tip). */
.lr__meta{font-size:var(--fs-footnote);color:var(--ink-muted);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.lr__go{color:var(--ink-muted);opacity:.6;transition:transform var(--dur-fast) var(--ease-out),opacity var(--dur-fast) var(--ease-out)}
/* 마우스 올림은 포인터 기기에서만(UI-006 규칙 7). */
@media (hover:hover){.lr__btn:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}.lr__btn:hover .lr__glyph{color:var(--tint-ink)}.lr__btn:hover .lr__go{transform:translateX(2px);opacity:1}}
.lr__tag{flex:none;min-width:44px;padding:4px 10px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:600;text-align:center;border:1px solid var(--tile-edge);color:var(--ink-muted)}
.lr__tag.soft{border-color:transparent;background:color-mix(in srgb,var(--tint) 14%,transparent);color:var(--tint-ink)}
.lr__tag.solid{border-color:transparent;background:var(--tint);color:var(--on-tint)}
</style>
