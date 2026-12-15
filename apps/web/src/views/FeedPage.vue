<script setup lang="ts">
import { BPageBar, type NavItem } from '@bitten/ui';

/**
 * 피드 안 한 쪽(프로필·활동·메시지 목록·대화)의 공통 틀(SHARE-009~012). 피드 첫 화면만 갤러리 안에 있고,
 * 그 안으로 들어간 쪽은 모두 같은 층의 전체 화면: 같은 머리(BPageBar), 같은 자리의 피드 막대.
 * dock = 아래 피드 막대 자리를 비운다(대화는 입력칸이 그 자리를 쓰므로 false). fill = 몸통이 스스로 스크롤한다(대화).
 */
defineProps<{
  label: string;
  title?: string | undefined;
  backLabel: string;
  actions?: readonly NavItem[];
  dock?: boolean;
  fill?: boolean;
}>();
const emit = defineEmits<{ back: []; select: [id: string] }>();
</script>
<template>
  <!-- 조상의 transform(쪽 전환)이 fixed를 가두지 않게 body로 옮긴다. -->
  <Teleport to="body">
    <section class="page" :class="{ dock, fill }" :aria-label="label">
      <BPageBar :title="title" :back="backLabel" :actions="actions" @back="emit('back')" @select="emit('select', $event)">
        <template v-if="$slots.title" #title><slot name="title" /></template>
      </BPageBar>
      <div class="body b-scroll-y"><slot /></div>
    </section>
  </Teleport>
</template>
<style scoped>
/* 메신저 관례: 앱 머리·탭 막대 위를 덮는 전체 화면. 넓은 화면은 옆 막대를 비운다. 피드 막대(FeedView .dock)가 이 위에 뜬다. */
.page{position:fixed;inset:0 0 0 var(--side-w);z-index:20;display:flex;flex-direction:column;background:var(--canvas);padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}
.body{flex:1;min-height:0}
.dock .body{padding-bottom:var(--shell-bottom)}
.fill .body{display:flex;flex-direction:column;overflow:hidden}
</style>
