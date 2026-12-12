<script setup lang="ts">
import { computed } from 'vue';

/**
 * Structure: 누적 막대 + 범례(Apple 저장 공간 패턴). 한 막대 안에 몫을 쌓고 남은 몫은 트랙으로 둔다.
 * 색은 의미 세 단계만: tint(주인공) · accent(작은 몫도 구별) · ink(보조) · faint(기타). 경고는 막대 전체 tone으로.
 */
export type StackedTone = 'tint' | 'accent' | 'ink' | 'faint';
export interface StackedPart {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly tone: StackedTone;
  /** 범례에 보일 값 글자(단위 포함). */
  readonly text: string;
}
const props = defineProps<{ parts: readonly StackedPart[]; total: number; label: string; warning?: boolean }>();

const shown = computed(() => {
  const total = Math.max(props.total, 1);
  return props.parts.filter((p) => p.value > 0).map((p) => ({ ...p, share: Math.min(p.value / total, 1) }));
});
const used = computed(() => Math.round(shown.value.reduce((n, p) => n + p.share, 0) * 100));
</script>
<template>
  <div class="b-stacked" :class="{ warning }">
    <div class="bar" role="meter" :aria-label="label" :aria-valuenow="used" aria-valuemin="0" aria-valuemax="100">
      <i v-for="p in shown" :key="p.key" :class="p.tone" :style="{ flexGrow: p.share }" />
      <span class="rest" :style="{ flexGrow: Math.max(0, 1 - used / 100) }" />
    </div>
    <ul class="legend">
      <li v-for="p in shown" :key="p.key"><b :class="p.tone" aria-hidden="true" />{{ p.label }} <span>{{ p.text }}</span></li>
    </ul>
  </div>
</template>
<style scoped>
.bar{display:flex;gap:2px;height:8px;border-radius:var(--r-pill);overflow:hidden;background:var(--meter-track)}
.bar i{flex-basis:0;min-width:6px;transform-origin:left;animation:b-stacked-in var(--dur-slow) var(--ease-out) both}
.bar .rest{flex-basis:0}
.tint{background:var(--tint)}.accent{background:var(--accent)}.ink{background:color-mix(in srgb,var(--ink) 55%,transparent)}.faint{background:color-mix(in srgb,var(--ink) 22%,transparent)}
.warning .bar{outline:1px solid var(--warning);outline-offset:1px}
.legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin:8px 0 0;padding:0;list-style:none;font-size:var(--fs-caption);color:var(--ink-muted)}
.legend b{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:0}
.legend span{font-variant-numeric:tabular-nums;color:var(--ink)}
@keyframes b-stacked-in{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.bar i{animation:none}}
</style>
