<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useOverflow } from '../measure/size';

const props = withDefaults(defineProps<{ text: string; lines?: number; code?: boolean }>(), { lines: 2, code: false });
const open = defineModel<boolean>('open', { default: false });
const overflow = defineModel<boolean>('overflow', { default: false });
const el = ref<HTMLElement>();
const { over, recheck } = useOverflow(el);
// 펼친 동안은 토글이 사라지지 않게 넘침을 유지한다.
watch([over, open], () => (overflow.value = over.value || open.value), { immediate: true });
watch(
  () => props.text,
  () => void nextTick(recheck),
);
// 접으면 처음부터 보이게(스크롤 위치가 남아 중간이 보이지 않게).
watch(open, (now) => {
  if (!now) el.value?.scrollTo({ top: 0, behavior: 'smooth' });
});
const style = computed(() => ({ '--clamp-lines': props.lines }));
</script>
<template>
  <p ref="el" class="clamp" :class="{ open, code, 'b-scroll-y': open }" :style="style" :tabindex="open ? 0 : undefined">{{ text }}</p>
</template>
<style scoped>
.clamp{--line:1.35em;margin:0;line-height:1.35;overflow-wrap:anywhere;white-space:pre-line;min-height:calc(var(--line) * var(--clamp-lines));max-height:calc(var(--line) * var(--clamp-lines));transition:max-height var(--dur-base) var(--ease-in-out)}
/* 접힘 끝은 옅게 지워 이어짐을 알린다(줄임표 대신: 높이 전환과 함께 움직일 수 있다). */
.clamp:not(.open){overflow:hidden;mask-image:linear-gradient(to bottom,black calc(100% - .9em),transparent)}
.clamp.code{--line:1.45em;font-family:var(--font-mono);font-weight:500;font-size:var(--fs-footnote);line-height:1.45}
/* 펼침: 화면을 덮지 않게 상한, 안에서만 스크롤. 끝을 옅게 지워 아래에 더 있음을 알린다. */
.clamp.open{mask-image:linear-gradient(to bottom,black calc(100% - 24px),transparent);padding-bottom:16px;max-height:min(24dvh,240px);touch-action:pan-y}
</style>
