<script lang="ts">
/** 동시에 하나만 재생: 새로 재생하면 앞의 것을 멈춘다(피드·뷰어 공통). */
let playing: HTMLAudioElement | undefined;
</script>
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BPressButton from '../../control/BPressButton.vue';
import { t } from '../../copy';
import BIcon from '../../icons/BIcon.vue';
import { clock, peaksOf } from './peaks';

/**
 * 소리 재생기(GAL-001 7). 재생·멈춤 · 실제 파형(보일 때 한 번 디코드) · 끌어서 탐색 · 경과/전체 시간.
 * 파형은 슬라이더(←/→ 5초, Home/End). 못 열면 failed.
 */
const props = withDefaults(defineProps<{ src: string | undefined; duration?: number | undefined; bars?: number }>(), { bars: 48 });
const emit = defineEmits<{ failed: [] }>();

const root = ref<HTMLElement>();
const el = ref<HTMLAudioElement>();
const wave = ref<HTMLElement>();
const on = ref(false);
const at = ref(0);
const total = ref(props.duration ?? 0);
const peaks = ref<number[]>();
const dragging = ref(false);

const progress = computed(() => (total.value > 0 ? Math.min(1, at.value / total.value) : 0));
const heights = computed(() => peaks.value ?? Array.from({ length: props.bars }, () => 0));

let frame = 0;
const tick = () => {
  if (el.value && !dragging.value) at.value = el.value.currentTime;
  frame = requestAnimationFrame(tick);
};

async function toggle() {
  const a = el.value;
  if (!a) return;
  if (!a.paused) return a.pause();
  await load();
  if (playing && playing !== a) playing.pause();
  playing = a;
  if (a.ended || (total.value && a.currentTime >= total.value)) a.currentTime = 0;
  void a.play().catch(() => emit('failed'));
}

const onPlay = () => {
  on.value = true;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
};
const onPause = () => {
  on.value = false;
  cancelAnimationFrame(frame);
  if (el.value) at.value = el.value.currentTime;
};
const onMeta = () => {
  const d = el.value?.duration;
  if (d && Number.isFinite(d)) total.value = d;
};

function seekTo(seconds: number) {
  const a = el.value;
  const s = Math.max(0, Math.min(total.value || 0, seconds));
  at.value = s;
  if (a) a.currentTime = s;
}
const ratioAt = (e: PointerEvent) => {
  const r = wave.value?.getBoundingClientRect();
  return r && r.width ? Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) : 0;
};
function down(e: PointerEvent) {
  if (!total.value) return;
  dragging.value = true;
  wave.value?.setPointerCapture(e.pointerId);
  at.value = ratioAt(e) * total.value;
}
function move(e: PointerEvent) {
  if (dragging.value) at.value = ratioAt(e) * total.value;
}
function up(e: PointerEvent) {
  if (!dragging.value) return;
  dragging.value = false;
  seekTo(ratioAt(e) * total.value);
}
const KEYS: Record<string, (s: number) => number> = {
  ArrowRight: (s) => s + 5,
  ArrowUp: (s) => s + 5,
  ArrowLeft: (s) => s - 5,
  ArrowDown: (s) => s - 5,
  Home: () => 0,
  End: () => total.value,
};
function key(e: KeyboardEvent) {
  const to = KEYS[e.key];
  if (!to || !total.value) return;
  e.preventDefault();
  seekTo(to(at.value));
}

/**
 * 보일 때 한 번만 받아 재생은 메모리 사본으로(Range 없는 응답도 탐색되게), 파형은 그 바이트를 디코드.
 * 화면 밖 첨부는 받지 않는다.
 */
const local = ref<string>();
let loading: Promise<void> | undefined;
const load = () => (loading ??= measure());
async function measure() {
  if (!props.src) return;
  try {
    const blob = await (await fetch(props.src)).blob();
    local.value = URL.createObjectURL(blob);
    const bytes = await blob.arrayBuffer();
    const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes);
    const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
    peaks.value = peaksOf(chans, props.bars);
    if (!total.value) total.value = buf.duration;
  } catch {
    peaks.value = undefined;
  }
}
let seen: IntersectionObserver | undefined;
onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return void load();
  seen = new IntersectionObserver((list) => {
    if (!list.some((x) => x.isIntersecting)) return;
    seen?.disconnect();
    void load();
  });
  if (root.value) seen.observe(root.value);
});
watch(
  () => props.src,
  () => {
    drop();
    peaks.value = undefined;
    at.value = 0;
    total.value = props.duration ?? 0;
    void load();
  },
);
function drop() {
  if (local.value) URL.revokeObjectURL(local.value);
  local.value = undefined;
  loading = undefined;
}
onBeforeUnmount(() => {
  drop();
  seen?.disconnect();
  cancelAnimationFrame(frame);
  if (playing === el.value) playing = undefined;
});
</script>
<template>
  <div ref="root" class="player" :class="{ on, ready: !!peaks }" :style="{ '--p': progress }">
    <audio ref="el" :src="local ?? src" preload="metadata" @play="onPlay" @pause="onPause" @ended="onPause" @loadedmetadata="onMeta" @error="emit('failed')" />
    <BPressButton variant="primary" shape="round" class="go" :label="on ? t('audio.player.pause') : t('audio.player.play')" :aria-pressed="on" @click="void toggle()">
      <BIcon :name="on ? 'pause' : 'play'" :size="20" filled />
    </BPressButton>
    <div
      ref="wave"
      class="wave"
      role="slider"
      tabindex="0"
      :aria-label="t('audio.player.seek')"
      aria-valuemin="0"
      :aria-valuemax="Math.round(total)"
      :aria-valuenow="Math.round(at)"
      :aria-valuetext="t('audio.player.time', { at: clock(at), total: clock(total) })"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="up"
      @pointercancel="up"
      @keydown="key"
    >
      <span v-for="(h, i) in heights" :key="i" class="bar" :class="{ done: (i + 0.5) / heights.length <= progress }" :style="{ '--h': h }" />
    </div>
    <span class="time">{{ clock(on || at > 0 ? at : total) }}</span>
  </div>
</template>
<style scoped>
.player{display:flex;align-items:center;gap:12px;min-width:0;padding:8px 14px 8px 8px;border-radius:var(--r-pill);background:var(--tile);color:var(--ink)}
audio{display:none}
.go{width:44px;height:44px}
.wave{flex:1;min-width:0;height:36px;display:flex;align-items:center;column-gap:clamp(0px,.6%,2px);overflow:hidden;cursor:pointer;touch-action:none;border-radius:var(--r-photo)}
.wave:focus-visible{outline:2px solid var(--tint);outline-offset:4px}
.bar{flex:1;min-width:1px;height:100%;border-radius:var(--r-pill);background:color-mix(in srgb,var(--ink) 24%,transparent);
  transform:scaleY(calc(.1 + .9 * var(--h)));transform-origin:center;
  transition:transform var(--dur-slow) var(--ease-out),background-color var(--dur-fast) linear}
.bar.done{background:var(--tint)}
.time{flex:none;min-width:4ch;text-align:right;font-size:var(--fs-footnote);font-weight:600;font-variant-numeric:tabular-nums;color:var(--ink-muted)}
.on .time{color:var(--ink)}
@media (prefers-reduced-motion:reduce){.bar{transition:none}}
</style>
