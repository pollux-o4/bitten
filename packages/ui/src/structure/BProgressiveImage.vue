<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{ src: string; alt: string; placeholder?: string | undefined; fit?: 'contain' | 'cover' }>(),
  {
    fit: 'contain',
  },
);
const emit = defineEmits<{
  /** 본 이미지가 보이기 시작함. */
  load: [];
  error: [];
  /** 처음 무언가 보이는 순간(자리표시가 있으면 그것, 없으면 본 이미지). 공유 요소 전환을 여기에 건다. */
  shown: [el: HTMLElement];
}>();

type State = 'loading' | 'fade' | 'instant';
const state = ref<State>('loading');
const root = ref<HTMLElement>();
const full = ref<HTMLImageElement>();
let shown = false;
const show = () => {
  if (shown || !root.value) return;
  shown = true;
  emit('shown', root.value);
};
const settle = (next: Exclude<State, 'loading'>) => {
  if (state.value !== 'loading') return;
  state.value = next;
  show();
  emit('load');
};
const checkCached = async () => {
  await nextTick();
  if (full.value?.complete && full.value.naturalWidth > 0) settle('instant');
};
onMounted(checkCached);
watch(
  () => props.src,
  () => {
    state.value = 'loading';
    void checkCached();
  },
);
/** 디코드까지 끝난 뒤 바꾼다: 받기만 하고 바꾸면 한 프레임 비어 깜빡인다. */
async function reveal() {
  const src = props.src;
  await full.value?.decode().catch(() => undefined);
  if (src === props.src) settle('fade');
}
</script>
<template>
  <div ref="root" class="pi" :class="`pi--${fit}`" :data-state="state">
    <img v-if="placeholder && state !== 'instant'" class="pi__ph" :src="placeholder" alt="" aria-hidden="true" draggable="false" loading="lazy" @load="show" />
    <img ref="full" class="pi__full" :class="`is-${state}`" :src="src" :alt="alt" draggable="false" loading="lazy" decoding="async" @load="reveal" @error="emit('error')" />
  </div>
</template>
<style scoped>
.pi{position:relative;overflow:hidden}
.pi img{position:absolute;inset:0;width:100%;height:100%;user-select:none;-webkit-user-drag:none}
.pi--contain img{object-fit:contain}
.pi--cover img{object-fit:cover}
.pi__ph{filter:blur(6px)}
/* 저화질 → 원본: 흐림을 걷으며 겹쳐 바꾼다(두 장이 따로 보이지 않게). 끝나면 아래 저화질은 치운다(투명 그림 대비). */
.pi__full{opacity:0;filter:blur(6px)}
.pi__full.is-fade{opacity:1;filter:none;transition:opacity var(--dur-base) var(--ease-out),filter var(--dur-base) var(--ease-out)}
.pi__full.is-instant{opacity:1;filter:none}
.pi[data-state='fade'] .pi__ph{opacity:0;transition:opacity 0s var(--dur-base)}
@media (prefers-reduced-motion: reduce){.pi__full,.pi__full.is-fade{filter:none}}
</style>
