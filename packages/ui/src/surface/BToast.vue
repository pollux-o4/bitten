<script setup lang="ts">
import './glass.css';

/** Surface: 화면 아래에 잠깐 뜨는 알림. action이 있으면 되돌리기 같은 복구 동작을 운반한다. */
defineProps<{ message: string; action?: string; tone?: 'default' | 'danger' }>();
defineEmits<{ action: [] }>();
</script>
<template>
  <div class="toast glass" :class="tone" role="status" aria-live="polite">
    <span>{{ message }}</span>
    <button v-if="action" type="button" @click="$emit('action')">{{ action }}</button>
  </div>
</template>
<style scoped>
.toast{max-width:420px;margin:0 auto;display:flex;align-items:center;gap:12px;justify-content:space-between;border-radius:var(--r-pill);padding:0 18px;min-height:var(--touch);box-sizing:border-box;font-size:var(--fs-footnote)}
.toast:has(button){padding-right:0}
/* 긴 이름이 들어와도 두 줄까지만, 버튼은 눌리지 않게. */
.toast span{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.toast button{flex:none;white-space:nowrap}
.toast.danger span{color:var(--danger)}
.toast button{min-height:var(--touch);padding:0 14px;border:0;border-radius:var(--r-pill);background:none;color:var(--tint-ink);font:700 var(--fs-footnote) var(--font-sans);cursor:pointer;transition:transform var(--dur-fast) var(--ease-out)}
.toast button:active{transform:scale(.96)}
</style>
