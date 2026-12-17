<script setup lang="ts">
import { ref, useId } from 'vue';
import BIcon from '../icons/BIcon.vue';
import { fixedRect, fixedView } from '../measure/fixed-rect';

/**
 * Structure: 작은 ? 버튼 + 누르면 그 아래로 내려오는 설명 풍선(네이티브 popover: 바깥 누름·Esc로 닫힘, 맨 위 층).
 * 설명은 필요할 때만(점진 공개). 제목 줄을 설명으로 채우거나 잘라 보이지 않는다.
 * 보이는 점은 18px, 누르는 칸은 44px(터치 대상). 풍선은 버튼 쪽에서 자라난다(origin-aware).
 */
defineProps<{ text: string; label: string }>();
const id = `info-${useId()}`;
const btn = ref<HTMLButtonElement>();
const tip = ref<HTMLElement>();
const open = ref(false);

/** 열리기 직전(beforetoggle)에 자리를 잡아 튀지 않게: 버튼 바로 아래, 가장자리 8px 안쪽, 아래가 모자라면 위로. */
function place(e: Event) {
  const t = e as ToggleEvent;
  open.value = t.newState === 'open';
  if (!open.value || !btn.value || !tip.value) return;
  const r = fixedRect(btn.value);
  const vw = fixedView().width;
  const el = tip.value;
  const w = Math.min(280, vw - 16);
  el.style.width = `${w}px`;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), vw - w - 8);
  const below = r.bottom + 6;
  const h = el.offsetHeight || 80;
  const top = below + h > innerHeight - 8 ? Math.max(8, r.top - 6 - h) : below;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.style.transformOrigin = `${r.left + r.width / 2 - left}px ${top < r.top ? '100%' : '0'}`;
}
</script>
<template>
  <button ref="btn" type="button" class="info" :aria-label="label" :aria-expanded="open" :popovertarget="id">
    <BIcon name="help" :size="18" />
  </button>
  <div :id="id" ref="tip" popover="auto" class="tip" @beforetoggle="place">{{ text }}</div>
</template>
<style scoped>
.info{flex:none;display:inline-grid;place-items:center;width:var(--touch);height:var(--touch);margin:calc((var(--touch) - 22px) / -2);padding:0;border:0;border-radius:50%;background:none;color:var(--ink-muted);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out)}
.info[aria-expanded='true']{color:var(--tint)}
.info:active{transform:scale(.92)}
.info:focus-visible{outline:2px solid var(--tint);outline-offset:-10px}
@media (hover:hover) and (pointer:fine){.info:hover{color:var(--ink)}}
.tip{position:fixed;inset:auto;margin:0;padding:10px 12px;border:0;border-radius:var(--r-control);background:var(--ink);color:var(--canvas);font-size:var(--fs-footnote);line-height:1.5;font-weight:500;text-align:left;word-break:keep-all;overflow-wrap:anywhere;box-shadow:0 8px 24px color-mix(in srgb,var(--canvas) 50%,transparent);
  opacity:0;transform:scale(.96) translateY(-4px);transition:opacity var(--dur-fast) var(--ease-out),transform var(--dur-fast) var(--ease-out),display var(--dur-fast) allow-discrete,overlay var(--dur-fast) allow-discrete}
.tip:popover-open{opacity:1;transform:none}
@starting-style{.tip:popover-open{opacity:0;transform:scale(.96) translateY(-4px)}}
</style>
