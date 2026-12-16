<script setup lang="ts">
export type LinkState = 'done' | 'active' | 'off';
export interface LinkMapParts {
  pc: LinkState;
  link: LinkState;
  phone: LinkState;
  app: LinkState;
}
withDefaults(
  defineProps<{
    parts: LinkMapParts;
    label: string;
    pcLabel: string;
    linkLabel: string;
    phoneLabel: string;
    other?: 'phone' | 'laptop';
  }>(),
  { other: 'phone' },
);
</script>
<template>
  <svg class="map" viewBox="0 0 320 132" role="img" :aria-label="label">
    <g class="node" :class="parts.pc">
      <rect class="halo" x="22" y="22" width="96" height="66" rx="14" />
      <rect class="body" x="30" y="30" width="80" height="50" rx="7" />
      <path class="body" d="M70 80v10M54 92h32" />
      <path v-if="parts.pc === 'done'" class="tick" pathLength="1" d="M58 55l8 8 16-16" />
    </g>
    <g class="link" :class="parts.link">
      <path class="rail" d="M124 55H232" />
      <path class="flow" d="M124 55H232" />
      <circle class="end" cx="124" cy="55" r="3.5" />
      <circle class="end" cx="232" cy="55" r="3.5" />
      <text class="tag" x="178" y="42" text-anchor="middle">{{ linkLabel }}</text>
    </g>
    <g v-if="other === 'laptop'" class="node" :class="parts.phone">
      <rect class="halo" x="226" y="20" width="88" height="74" rx="14" />
      <rect class="body" x="236" y="28" width="68" height="48" rx="6" />
      <path class="body" d="M226 84h88" />
    </g>
    <g v-else class="node" :class="parts.phone">
      <rect class="halo" x="238" y="10" width="64" height="96" rx="16" />
      <rect class="body" x="246" y="18" width="48" height="80" rx="9" />
      <path class="body" d="M264 91h12" />
    </g>
    <g class="app" :class="parts.app">
      <rect class="tile" x="258" :y="other === 'laptop' ? 40 : 42" width="24" height="24" rx="6" />
      <path v-if="parts.app === 'done'" class="tick on" pathLength="1" :d="other === 'laptop' ? 'M264 52l4 4 8-8' : 'M264 54l4 4 8-8'" />
    </g>
    <text class="cap" x="70" y="124" text-anchor="middle">{{ pcLabel }}</text>
    <text class="cap" x="270" y="124" text-anchor="middle">{{ phoneLabel }}</text>
  </svg>
</template>
<style scoped>
.map{display:block;width:100%;max-width:400px;height:auto;margin:0 auto;overflow:visible}
.body,.rail,.flow,.tile{fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;transition:stroke var(--dur-base) ease,fill var(--dur-base) ease,opacity var(--dur-base) ease}
.cap,.tag{font-size:var(--fs-caption);font-weight:600;fill:var(--ink-muted)}
.off .body,.off.link .rail,.off .tile{stroke:color-mix(in srgb,var(--ink) 25%,transparent)}
.off .tile{stroke-dasharray:4 4}
.active .body,.active .tile{stroke:var(--tint)}
.done .body{stroke:var(--tint);fill:color-mix(in srgb,var(--tint) 12%,transparent)}
.halo{fill:color-mix(in srgb,var(--tint) 14%,transparent);opacity:0;transform-box:fill-box;transform-origin:center}
.active .halo{animation:map-breathe 1.8s var(--ease-in-out) infinite}
@keyframes map-breathe{0%,100%{opacity:0;transform:scale(.96)}50%{opacity:1;transform:scale(1.02)}}
.rail{stroke-dasharray:2 7}
.flow{stroke:var(--tint);stroke-dasharray:10 12;opacity:0}
.active .rail{stroke:color-mix(in srgb,var(--tint) 30%,transparent)}
.active .flow{opacity:1;animation:map-flow 1.1s linear infinite}
@keyframes map-flow{to{stroke-dashoffset:-22}}
.done.link .rail{stroke:var(--tint);stroke-dasharray:none}
.end{fill:color-mix(in srgb,var(--ink) 25%,transparent);transition:fill var(--dur-base) ease}
.active .end,.done .end{fill:var(--tint)}
.done.link .tag,.active.link .tag{fill:var(--tint-ink)}
.active.app .tile{animation:map-breathe-tile 1.8s var(--ease-in-out) infinite;transform-box:fill-box;transform-origin:center}
@keyframes map-breathe-tile{50%{transform:scale(1.12)}}
.done.app .tile{stroke:var(--tint);fill:var(--tint);animation:map-pop var(--dur-base) var(--ease-out);transform-box:fill-box;transform-origin:center}
@keyframes map-pop{from{transform:scale(.6)}}
.tick{fill:none;stroke:var(--tint);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;animation:map-ink var(--dur-slow) var(--ease-out)}
.tick.on{stroke:var(--on-tint);stroke-width:2.5}
@keyframes map-ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
</style>
