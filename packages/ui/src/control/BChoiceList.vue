<script setup lang="ts" generic="T extends string">
import BIcon from '../icons/BIcon.vue';

/**
 * Control: 뜻을 함께 읽어야 고를 수 있는 하나 고르기(라디오 카드). 줄마다 이름 + 한 줄 뜻, 손가락 크기.
 * 값이 없으면(섞인 묶음 등) 아무것도 고르지 않은 상태. 짧은 낱말만으로 충분하면 BSegmented.
 */
defineProps<{
  label: string;
  options: readonly { value: T; label: string; desc: string; disabled?: boolean }[];
  modelValue: T | undefined;
}>();
defineEmits<{ 'update:modelValue': [value: T] }>();
</script>
<template>
  <div class="choices" role="radiogroup" :aria-label="label">
    <button v-for="o in options" :key="o.value" type="button" role="radio" class="card" :aria-checked="modelValue === o.value" :disabled="o.disabled"
      @click="$emit('update:modelValue', o.value)">
      <span class="dot" aria-hidden="true"><BIcon v-if="modelValue === o.value" name="check" :size="14" /></span>
      <span class="text"><b>{{ o.label }}</b><span class="desc">{{ o.desc }}</span></span>
    </button>
  </div>
</template>
<style scoped>
.choices{display:grid;gap:8px}
.card{display:flex;align-items:center;gap:14px;min-height:60px;padding:10px 16px;border:1px solid var(--tile-edge);border-radius:var(--r-control);background:var(--tile);color:var(--ink);font:inherit;text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform var(--dur-fast) var(--ease-out),background-color var(--dur-fast) ease,border-color var(--dur-fast) ease,box-shadow var(--dur-fast) ease}
.card:active:not(:disabled){transform:scale(.98)}
.card:disabled{opacity:var(--dim-disabled);cursor:not-allowed}
.card[aria-checked='true']{border-color:var(--tint);box-shadow:inset 0 0 0 1px var(--tint)}
.card:focus-visible{outline:2px solid var(--tint-ink);outline-offset:2px}
.dot{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;border:1.5px solid var(--control-edge);color:var(--on-tint);transition:background-color var(--dur-fast) ease,border-color var(--dur-fast) ease}
.card[aria-checked='true'] .dot{border-color:var(--tint);background:var(--tint)}
.text{display:grid;gap:2px;min-width:0}
.text b{font-size:var(--fs-body);font-weight:600}
.desc{font-size:var(--fs-footnote);color:var(--ink-muted)}
@media (hover:hover) and (pointer:fine){.card:hover:not(:disabled):not([aria-checked='true']){background:var(--control)}}
</style>
