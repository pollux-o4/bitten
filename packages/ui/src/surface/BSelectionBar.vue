<script setup lang="ts">
import './glass.css';

/**
 * Surface: 여러 장 고르기 작업 바(사진 앱). 고르는 동안 아래 탭 바 자리를 덮어 대신한다 — 엄지 닿는 곳에 취소·상태·동작.
 * 셸은 [data-covers-dock]가 있으면 탭 바를 숨긴다(유리 너머로 겹쳐 보이지 않게).
 * #lead = 취소·개수, 기본 = 동작 버튼(on-glass). 나타날 때 아래에서 떠오른다(스프링).
 */
defineProps<{ label: string }>();
</script>
<template>
  <Transition name="sbar" appear>
    <div class="sbar glass" role="toolbar" :aria-label="label" data-covers-dock>
      <div class="sbar__lead"><slot name="lead" /></div>
      <div class="sbar__acts"><slot /></div>
    </div>
  </Transition>
</template>
<style scoped>
.sbar{position:fixed;z-index:7;left:calc(50% + var(--side-w) / 2);bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(480px,calc(100% - 24px));min-height:64px;box-sizing:border-box;display:flex;align-items:center;gap:8px;padding:6px;border-radius:var(--r-pill)}
.sbar__lead{display:flex;align-items:center;gap:6px;min-width:0;flex:1}
.sbar__lead>:first-child{flex-shrink:0}
.sbar__acts{display:flex;gap:2px;flex-shrink:0}
.sbar__acts:empty{display:none}
.sbar-enter-active{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-slow) var(--ease-out)}
.sbar-leave-active{transition:opacity var(--dur-fade) var(--ease-out),transform var(--dur-base) var(--ease-out)}
.sbar-enter-from,.sbar-leave-to{opacity:0;transform:translate(-50%,16px)}
</style>
