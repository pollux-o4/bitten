<script setup lang="ts" generic="T">
import { BChip, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { visibleCount } from '../lib/options';

/** 한 층 4±1(ADR-0003): 5개까지는 다 펼치고, 넘으면 앞 4개 + "더 보기". 옵션 목록이 모두 이 규칙 하나를 쓴다. */
const props = defineProps<{ items: readonly T[]; noun: string }>();
defineSlots<{ default(p: { item: T }): unknown }>();
const more = ref(false);
const shown = computed(() => (more.value ? props.items : props.items.slice(0, visibleCount(props.items.length))));
const hidden = computed(() => props.items.length - visibleCount(props.items.length));
</script>
<template>
  <template v-for="(item, i) in shown" :key="i"><slot :item="item" /></template>
  <BChip v-if="hidden > 0" :pressed="more" @toggle="more = !more">
    {{ more ? t('control.fold.less') : t('fold.list.more', { noun, count: hidden }) }}
  </BChip>
</template>
