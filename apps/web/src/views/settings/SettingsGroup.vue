<script setup lang="ts">
import { BBentoGrid } from '@bitten/ui';
import { useId } from 'vue';
import { type ProFeature, useProLock } from '../../lib/plan';
import ProLock from './ProLock.vue';

/**
 * 설정 묶음 하나(UI-002): 작은 캡션 제목 + 칸 격자. 위계는 캡션 → 칸 제목(본문 굵게) → 내용.
 * order(0부터)로 묶음 단위 등장 차례를 정한다: 제목이 먼저, 묶음 안 칸은 함께(한 묶음 = 한 입장).
 * pro: 묶음 전체가 Pro 기능이면 잠겼을 때 칸 대신 잠김 표시 하나(UI-012 4)를 그린다. title이 없으면(상세 화면: 머리글이 이미 말함) 캡션 없이 칸만.
 */
const props = defineProps<{ title?: string; order: number; pro?: ProFeature }>();
const id = useId();
const k = (n: number) => ({ '--enter-k': props.order * 2 + n });
const locked = useProLock(props.pro);
</script>
<template>
  <section class="group" :aria-labelledby="title ? id : undefined">
    <h2 v-if="title" :id="id" class="b-enter" :style="k(0)">{{ title }}</h2>
    <BBentoGrid :style="k(1)">
      <ProLock v-if="locked" />
      <slot v-else />
    </BBentoGrid>
  </section>
</template>
<style scoped>
.group{margin-top:36px;scroll-margin-top:var(--shell-top)}
h2{margin:0 6px 10px;font-size:var(--fs-footnote);font-weight:600;letter-spacing:.02em;color:var(--ink-muted)}
/* 격자의 칸별 차례(nth-child)를 덮어 묶음 차례를 물려받는다. */
.group :deep(.b-grid>*:nth-child(n)){--enter-k:inherit}
.group :deep(.b-tile__label){font-size:var(--fs-body);font-weight:650;color:var(--ink);margin-bottom:12px}
</style>
