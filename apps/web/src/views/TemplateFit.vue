<script setup lang="ts">
// WF-002 구동 적절성: 가장 큰 모델↔VRAM, 모델 전체↔RAM. 결론 한 줄 + 근거 막대(넘는 만큼은 점선).
import { BIcon, BValue, t } from '@bitten/ui';
import { computed } from 'vue';
import type { FitResult } from '../lib/officialTemplates';

const props = defineProps<{ fit: FitResult | undefined; checking: boolean; bare?: boolean }>();
const gb = (n: number) => n.toFixed(1);
/** 막대 전체 = 필요·가진 것 중 큰 쪽. 넘는 만큼은 가진 끝 밖에 빗금으로 그린다. 한도는 판정이 비교한 값 그대로(SSoT: fitOf). */
const pct = (n: number, m: { need: number; have: number }) => `${(n / Math.max(m.need, m.have)) * 100}%`;
const meters = computed(() => {
  const f = props.fit;
  if (!f) return [];
  const out = [{ key: 'vram', label: t('official.fit.vram'), need: f.largest, have: f.vram }];
  if (f.ram !== undefined) out.push({ key: 'ram', label: t('official.fit.ram'), need: f.total, have: f.ram });
  return out;
});
const state = computed(() => props.fit?.fit ?? (props.checking ? 'checking' : 'unknown'));
const VERDICT = {
  roomy: 'official.fit.roomy',
  tight: 'official.fit.tight',
  short: 'official.fit.short',
  checking: 'official.fit.checking',
  unknown: 'official.fit.unknown',
} as const;
const HINT = { tight: 'official.fit.tightHint', short: 'official.fit.shortHint' } as const;
const hint = computed(() => (state.value === 'tight' || state.value === 'short' ? HINT[state.value] : undefined));
</script>
<template>
  <section class="fit" :class="{ bare }" :data-fit="state" :aria-busy="checking || undefined" aria-live="polite">
    <header v-if="!bare" class="head">
      <span class="pip" aria-hidden="true">
        <svg v-if="state === 'roomy'" class="tick" viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg>
        <BIcon v-else-if="state === 'tight' || state === 'short'" name="alert" :size="13" />
      </span>
      <span class="verdict">{{ t(VERDICT[state]) }}</span>
      <span class="where">{{ t('official.fit.title') }}</span>
    </header>
    <div v-if="meters.length" class="meters">
      <div v-for="m in meters" :key="m.key" class="meter" :data-over="m.need > m.have || undefined" :style="{ '--have': pct(m.have, m), '--need': pct(m.need, m) }">
        <p class="m-top">
          <span class="m-label"><span class="m-ico" aria-hidden="true"><BIcon :name="m.key === 'vram' ? 'chip' : 'memory'" :size="15" /></span>{{ m.label }}</span>
          <span v-if="m.need > m.have" class="m-over">{{ t('official.fit.over', { size: `+${gb(m.need - m.have)}GB` }) }}</span>
        </p>
        <div class="bar" aria-hidden="true">
          <i class="mine" /><i class="in" /><i v-if="m.need > m.have" class="out" /><i v-if="m.need > m.have" class="edge" />
        </div>
        <p class="keys">
          <span class="k"><i class="sw sw-need" />{{ t('official.fit.need') }} <BValue :value="gb(m.need)" unit="GB" enter /></span>
          <span class="k"><i class="sw sw-mine" />{{ t('official.fit.mine') }} <BValue :value="gb(m.have)" unit="GB" /></span>
        </p>
      </div>
    </div>
    <p v-if="hint" class="hint">{{ t(hint) }}</p>
  </section>
</template>
<style scoped>
.fit{--c:var(--ink-muted);margin-top:18px;padding:16px 18px 18px;border-radius:var(--r-control);background:var(--canvas);box-shadow:0 0 0 .5px color-mix(in srgb,var(--ink) 12%,transparent),0 1px 2px color-mix(in srgb,var(--ink) 4%,transparent)}
.fit[data-fit=roomy]{--c:var(--success)}
.fit[data-fit=tight],.fit[data-fit=short]{--c:var(--warning);--glow:var(--p-amber-400)}
.head{display:flex;align-items:center;gap:9px}
.pip{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;color:var(--c);background:color-mix(in srgb,var(--glow,var(--c)) 22%,transparent)}
.fit[data-fit=checking] .pip,.fit[data-fit=unknown] .pip{width:8px;height:8px;margin:0 7px;background:var(--c)}
.fit[data-fit=checking] .pip{flex:none;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;color:var(--c);background:color-mix(in srgb,var(--glow,var(--c)) 22%,transparent)}
.fit[data-fit=checking] .pip,.fit[data-fit=unknown] .pip{width:8px;height:8px;margin:0 7px;background:var(--c)}
.verdict{font-size:var(--fs-body);font-weight:650;letter-spacing:-.015em}
.fit[data-fit=checking] .verdict,.fit[data-fit=unknown] .verdict{font-weight:500;color:var(--ink-muted)}
.where{margin-left:auto;font-size:var(--fs-caption);color:var(--ink-muted);letter-spacing:.01em}
.meters{display:grid;gap:18px;margin-top:16px;padding-top:14px;border-top:.5px solid color-mix(in srgb,var(--ink) 9%,transparent)}
.m-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 10px;min-height:22px;font-size:var(--fs-footnote);font-weight:600;letter-spacing:-.01em}
.m-label{display:inline-flex;align-items:center;gap:8px}
.m-ico{display:grid;place-items:center;width:26px;height:26px;border-radius:var(--r-control);color:var(--ink);background:color-mix(in srgb,var(--ink) 7%,transparent)}
.m-over{padding:2px 8px;border-radius:var(--r-pill);font-size:var(--fs-caption);font-weight:650;color:var(--c);background:color-mix(in srgb,var(--glow,var(--c)) 24%,transparent);font-variant-numeric:tabular-nums;white-space:nowrap}
.bar{position:relative;height:12px}
.bar i{position:absolute;top:0;bottom:0;left:0;border-radius:var(--r-pill)}
.mine{width:var(--have);background:color-mix(in srgb,var(--ink) 9%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 16%,transparent)}
.in{width:min(var(--need),var(--have));background:color-mix(in srgb,var(--ink) 78%,transparent)}
.fit[data-fit=roomy] .in{background:var(--success)}
.bar .out{left:calc(var(--have) + 2px);width:calc(var(--need) - var(--have) - 2px);background:repeating-linear-gradient(-45deg,var(--glow,var(--c)) 0 3px,color-mix(in srgb,var(--glow,var(--c)) 30%,transparent) 3px 6px)}
.keys{display:flex;justify-content:space-between;gap:12px;margin:10px 0 0;font-size:var(--fs-caption);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.k{display:inline-flex;align-items:baseline;gap:5px;white-space:nowrap}
.k b{margin-left:2px;font-size:var(--fs-body);font-weight:600;color:var(--ink);letter-spacing:-.01em}
.sw{align-self:center;width:10px;height:10px;border-radius:var(--r-pill)}
.sw-need{background:color-mix(in srgb,var(--ink) 78%,transparent)}
.fit[data-fit=roomy] .sw-need{background:var(--success)}
.sw-mine{background:color-mix(in srgb,var(--ink) 9%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 22%,transparent)}
.fit.bare{margin:0;padding:0;background:none;box-shadow:none}
.fit.bare .meters{margin:0;padding:0;border:0}
.hint{margin:14px 0 0;font-size:var(--fs-caption);line-height:1.5;color:var(--ink-muted);text-wrap:pretty}
/* 등장: 바탕 → 채움(차오름) → 넘는 몫(이어서 드러남), 두 번째 칸은 조금 늦게. 한 번만. */
.bar i{transform-origin:left center}
.mine{animation:fade 260ms var(--ease-out) both}
.in{animation:grow var(--dur-slow) var(--spring) both}
.bar .out{animation:reveal 420ms var(--ease-out) 380ms both,march 1.4s linear .8s infinite;background-size:8.5px 8.5px}
.edge{left:var(--have);width:2px;margin-left:-1px;background:var(--canvas);animation:fade 200ms ease 380ms both}
.meter:nth-child(2) .in{animation-delay:70ms}
.meter:nth-child(2) .bar .out{animation-delay:450ms,.87s}
.meter:nth-child(2) .mine{animation-delay:40ms}
.m-over{animation:pop 320ms var(--ease-out) 420ms both}
.tick path{fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:draw 420ms var(--ease-out) 120ms forwards}
.fit[data-fit=tight] .pip,.fit[data-fit=short] .pip{animation:ring 900ms var(--ease-out) 200ms 1 both}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes march{to{background-position:17px 0}}
@keyframes fade{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:translateY(3px) scale(.96);filter:blur(2px)}}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes ring{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--glow,var(--c)) 55%,transparent)}100%{box-shadow:0 0 0 10px transparent}}
@keyframes pulse{50%{opacity:.35}}
.fit[data-fit=checking] .pip{animation:pulse 1.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.fit .pip,.bar i,.bar .out,.m-over{animation:none}.tick path{animation:none;stroke-dashoffset:0}}
</style>
