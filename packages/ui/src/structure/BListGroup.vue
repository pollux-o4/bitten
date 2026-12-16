<script setup lang="ts">
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';

/**
 * Structure: 제목이 붙은 행 묶음(설정·파일 앱의 그룹 리스트). 안에는 BListRow를 둔다.
 * 타일 안에서는 앞뒤 내용과 섹션 간격을 둔다.
 * collapsible이면 제목이 펼침 버튼이 된다(aria-expanded). 펼침 상태는 부모가 v-model:open으로 가진다. animate면 행(key 필수) 추가·제거를 전환한다. #actions는 제목 줄 끝의 버튼.
 */
withDefaults(
  defineProps<{ title: string; icon?: IconName; count?: number; collapsible?: boolean; animate?: boolean }>(),
  {
    collapsible: false,
  },
);
const open = defineModel<boolean>('open', { default: true });
</script>
<template>
  <section class="lg">
    <h2 class="lg__head">
      <component :is="collapsible ? 'button' : 'span'" class="lg__title" :type="collapsible ? 'button' : undefined"
        :aria-expanded="collapsible ? open : undefined" @click="collapsible && (open = !open)">
        <BIcon v-if="collapsible" name="chevron" :size="14" class="lg__chev" />
        <BIcon v-if="icon" :name="icon" :size="18" />
        <span class="lg__name">{{ title }}</span>
        <span v-if="count !== undefined" class="lg__count">{{ count }}</span>
      </component>
      <span v-if="$slots.actions" class="lg__actions"><slot name="actions" /></span>
    </h2>
    <Transition name="v-fold">
      <TransitionGroup v-if="open && animate" tag="ul" name="v-tile" class="lg__rows"><slot /></TransitionGroup>
      <ul v-else-if="open" class="lg__rows"><slot /></ul>
    </Transition>
  </section>
</template>
<style scoped>
.lg{border:1px solid var(--tile-edge);background:var(--tile);border-radius:var(--r-tile);box-shadow:var(--tile-shadow);overflow:hidden;min-width:0}
.b-tile .lg{margin-block:var(--gap-tile)}
.b-tile .lg:first-child{margin-top:0}
.b-tile .lg:last-child{margin-bottom:0}
.lg__head{margin:0;display:flex;align-items:center}
.lg__actions{flex:none;padding-right:8px}
.lg__title{display:flex;align-items:center;gap:8px;flex:1;min-width:0;min-height:var(--touch);padding:6px var(--pad-tile);border:0;background:none;font:inherit;font-size:var(--fs-footnote);font-weight:600;letter-spacing:.02em;color:var(--ink-muted);text-align:left}
button.lg__title{cursor:pointer}
@media (hover:hover){button.lg__title:hover{color:var(--ink)}}
button.lg__title:focus-visible{outline:2px solid var(--tint);outline-offset:-2px;border-radius:var(--r-tile)}
.lg__name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lg__chev{transition:transform var(--dur-fast) var(--ease-out)}
.lg__title[aria-expanded='true'] .lg__chev{transform:rotate(90deg)}
.lg__count{flex:none;white-space:nowrap;margin-left:auto;font-variant-numeric:tabular-nums;font-weight:500}
.lg__rows{position:relative;--glyph:36px;--glyph-gap:14px;list-style:none;margin:0;padding:0 0 6px;border-top:1px solid var(--tile-edge)}
</style>
