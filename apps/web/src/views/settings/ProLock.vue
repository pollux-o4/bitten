<script setup lang="ts">
import { BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { drillInto } from '../../lib/nav';
import { PLAN_PAGE } from '../../lib/plan';
import { routeHash } from '../../lib/views';

/**
 * UI-012 4 잠김 표시 하나: 숨기지 않고 자물쇠 · 한 줄 이유 · 「Pro 켜기」 버튼 하나. 잠긴 기능 칸은 모두 이걸 쓴다.
 * 「Pro 켜기」는 설정의 이용 칸(LIC-001)으로 데려간다.
 */
// 칸 이름은 묶음 제목이 이미 말하므로 칸 제목을 따로 두지 않는다(같은 말 두 번 금지).
withDefaults(defineProps<{ reason?: string }>(), { reason: () => t('plan.lock.reason') });
const toPlan = () => drillInto(routeHash('settings', PLAN_PAGE));
</script>
<template>
  <BTile :span="4" class="lock">
    <p class="lock__why"><BIcon name="lock" :size="18" /><span>{{ reason }}</span></p>
    <BPressButton variant="primary" @click="toPlan">{{ t('plan.lock.action') }}</BPressButton>
  </BTile>
</template>
<style scoped>
.lock{display:grid;gap:var(--gap-tile);justify-items:start}
.lock__why{margin:0;display:flex;align-items:center;gap:8px;color:var(--ink);font-size:var(--fs-body);font-weight:600;word-break:keep-all}
</style>
