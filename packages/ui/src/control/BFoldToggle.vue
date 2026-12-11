<script setup lang="ts">
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BPressButton from './BPressButton.vue';

/** Control: 접힌 긴 글 아래의 "펼치기 ⌄ / 접기 ⌃" 보조 단추. 접기 문구·모양·화살표 회전의 단일 원본(입력 칸·뷰어 공용). controls: 접히는 대상 id. */
defineProps<{ controls?: string }>();
const open = defineModel<boolean>({ required: true });
</script>
<template>
  <BPressButton variant="plain" class="fold" :class="{ open }" :aria-expanded="open" :aria-controls="controls" @click="open = !open">
    {{ t(open ? 'control.fold.less' : 'control.fold.more') }}<BIcon name="chevron" :size="14" class="chev" />
  </BPressButton>
</template>
<style scoped>
.fold{display:flex;align-items:center;gap:4px;padding-inline:10px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.chev{transform:rotate(90deg);transition:transform var(--dur-slow) var(--ease-in-out)}
.open .chev{transform:rotate(-90deg)}
</style>
