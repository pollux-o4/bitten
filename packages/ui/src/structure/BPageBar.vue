<script setup lang="ts">
import BPressButton from '../control/BPressButton.vue';
import BIcon from '../icons/BIcon.vue';
import type { NavItem } from '../surface/nav';
import BCountBadge from './BCountBadge.vue';

defineProps<{
  title?: string | undefined;
  back?: string | undefined;
  actions?: readonly (NavItem & { dot?: boolean | undefined })[] | undefined;
  sticky?: boolean;
  /** 제목을 보이지 않게(읽기 프로그램에는 그대로). 바깥 탭·제목이 이미 자리를 말할 때 같은 말을 두 번 쓰지 않는다. */
  quiet?: boolean;
}>();
const emit = defineEmits<{ back: []; select: [id: string] }>();
</script>
<template>
  <header class="bar" :class="{ root: !back, sticky }">
    <BPressButton v-if="back" variant="plain" shape="round" :label="back" @click="emit('back')"><BIcon name="back" /></BPressButton>
    <div class="title"><slot name="title"><h2 class="text" :class="{ 'b-tab-title': quiet }">{{ title }}</h2></slot></div>
    <div v-if="actions?.length" class="acts">
      <BPressButton v-for="a in actions" :key="a.id" variant="plain" shape="round" class="act" :label="a.label" @click="emit('select', a.id)">
        <span class="ico"><BIcon :name="a.icon" /><BCountBadge :count="a.badge" :dot="a.dot" /></span>
      </BPressButton>
    </div>
  </header>
</template>
<style scoped>
.bar{display:flex;align-items:center;gap:2px;min-height:52px;padding:4px 6px;min-width:0;box-sizing:border-box}
.bar.root{padding-left:16px}
.bar:has(.b-tab-title){min-height:44px;padding-block:0}
.sticky{position:sticky;top:0;z-index:2;background:var(--canvas)}
.title{flex:1;min-width:0;display:flex;align-items:center}
.text{margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--fs-title);font-weight:650;letter-spacing:var(--track-tight);line-height:var(--lh-tight)}
.root .text{font-size:var(--fs-headline);font-weight:700}
.acts{display:flex;align-items:center;gap:2px;margin-left:auto}
.ico{position:relative;display:inline-flex}
</style>
