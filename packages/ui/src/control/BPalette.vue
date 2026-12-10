<script setup lang="ts" generic="T extends string">
import BIcon from '../icons/BIcon.vue';
import type { IconName } from '../icons/paths';
import './neu.css';

/**
 * Control: 팔레트. 다섯 이하의 갈래를 홈 하나에 나란히 놓고, 고른 자리에만 돌 하나가 떠오른다. 다시 누르면 가라앉는다(고르지 않음).
 * 떠 있는 것이 하나뿐이라 무엇을 골랐는지가 곧 모양이다. 칸 폭이 같아 자리는 순번만으로 정해진다(재지 않는다).
 */
const props = defineProps<{
  label: string;
  options: readonly { value: T; label: string; icon: IconName; count: number }[];
}>();
const picked = defineModel<T | undefined>();
</script>
<template>
  <div class="palette neu-well" role="group" :aria-label="label"
    :style="{ '--n': props.options.length, '--at': props.options.findIndex((o) => o.value === picked) }">
    <span v-if="options.some((o) => o.value === picked)" class="stone" aria-hidden="true" />
    <button v-for="o in options" :key="o.value" type="button" class="cell" :aria-pressed="o.value === picked"
      :disabled="!o.count && o.value !== picked" @click="picked = o.value === picked ? undefined : o.value">
      <BIcon :name="o.icon" :size="24" /><span class="name">{{ o.label }}</span><span class="count">{{ o.count }}</span>
    </button>
  </div>
</template>
<style scoped>
/* 모서리는 동심원: 바깥 = 돌 + 홈 여백. */
.palette{--rim:4px;max-width:560px;--sink:var(--neu-pressed-sm);position:relative;display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));padding:var(--rim);border-radius:calc(var(--r-control) + var(--rim))}
.stone{position:absolute;inset:var(--rim) auto var(--rim) var(--rim);width:calc((100% - 2*var(--rim))/var(--n));transform:translateX(calc(100%*var(--at)));border-radius:var(--r-control);background:var(--neu-control);box-shadow:var(--neu-raised-sm);transition:transform var(--dur-base) var(--ease-in-out),opacity var(--dur-fade) var(--ease-out);pointer-events:none}
@starting-style{.stone{opacity:0}}
.cell{position:relative;min-height:76px;padding:10px 2px 8px;display:grid;justify-items:center;align-content:center;gap:2px;border:0;border-radius:var(--r-control);background:none;color:var(--ink-muted);font:500 var(--fs-footnote)/1.25 var(--font-sans);cursor:pointer;transition:color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out)}
.cell:active:not(:disabled){transform:scale(.96)}
.cell:disabled{opacity:.4;cursor:default}
.cell:focus-visible{outline-offset:-2px}
.name{margin-top:3px;color:var(--ink)}
.count{font-size:var(--fs-caption);font-variant-numeric:tabular-nums}
.cell[aria-pressed=true],.cell[aria-pressed=true] .name{color:var(--tint-ink);font-weight:700}
.cell[aria-pressed=true] .count{font-weight:500}
/* 고르면 잉크 선을 그 자리에서 다시 긋는다. */
.cell[aria-pressed=true] :deep(path){stroke-dasharray:1;animation:ink var(--dur-slow) var(--ease-out)}
@keyframes ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
</style>
