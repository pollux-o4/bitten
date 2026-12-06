<script setup lang="ts">
/** Control: 누르는 버튼. primary=강조색 채움, secondary=뉴모피즘 돌출, on-glass=Surface 위 평면형. */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'on-glass';
    shape?: 'pill' | 'round';
    disabled?: boolean;
    label?: string;
  }>(),
  { variant: 'secondary', shape: 'pill' },
);
</script>
<template>
  <button class="pb" :class="[variant, shape]" :disabled="disabled" :aria-label="label"><slot /></button>
</template>
<style scoped>
.pb{min-height:var(--touch);min-width:var(--touch);border:1px solid var(--neu-edge);border-radius:var(--r-control);padding:0 18px;font:600 var(--fs-body) var(--font-sans);color:var(--ink);background:var(--neu-control);box-shadow:var(--neu-raised-sm);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:box-shadow var(--dur-fast),transform var(--dur-fast) var(--spring)}
.pb.round{border-radius:50%;padding:0}
.pb:active:not(:disabled){box-shadow:var(--neu-pressed);transform:scale(.98);color:var(--tint)}
.pb.primary{background:var(--tint);color:var(--on-tint);border-color:transparent;box-shadow:var(--neu-raised-sm),inset 0 1px 0 rgba(255,255,255,.35)}
.pb.primary:active:not(:disabled){color:var(--on-tint);filter:brightness(.92)}
.pb.on-glass{background:transparent;box-shadow:none;border-color:var(--glass-edge)}
.pb.on-glass:active:not(:disabled){background:var(--glass-fill);box-shadow:none}
.pb:disabled{opacity:.4;cursor:default}
</style>
