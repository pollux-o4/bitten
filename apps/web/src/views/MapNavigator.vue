<script setup lang="ts">
import type { WorkflowLayoutDto } from '@bitten/contracts';
import { computed } from 'vue';
import type { Box, Pt } from '../lib/box';
import { navParts, seesWhole } from '../lib/mapNav';
import { SCREEN, useMedia } from '../lib/media';
import MapMinimap from './MapMinimap.vue';
import MapZoomBar from './MapZoomBar.vue';

/**
 * WF-003 지도 길잡이: 미니맵(어디를) + 확대 줄(얼마나)을 오른쪽 아래 유리 카드 하나에 모은다.
 * 무엇을 보일지는 navParts가 정하고, 자리는 떠 있는 면을 비켜 선 tools 좌표 하나다.
 * 확대 줄이 바닥에 고정되고 미니맵은 그 위에 얹힌다: 미니맵이 나타나거나 사라져도 확대 줄은 움직이지 않는다(화면 밀림 0).
 */
const props = defineProps<{
  layout: WorkflowLayoutDto;
  bounds: Box;
  seen: Box;
  editable: ReadonlySet<string>;
  focus?: string | undefined;
  percent: number;
  roomy: boolean;
}>();
const emit = defineEmits<{ center: [p: Pt]; zoomIn: []; zoomOut: []; actual: []; fit: [] }>();
const compact = useMedia(SCREEN.compact);
/** 높이가 낮은 화면(휴대폰 가로): 세로로 쌓으면 지도 절반을 가리니 옆으로. */
const short = useMedia(SCREEN.short);
const parts = computed(() =>
  navParts({ compact: compact.value, roomy: props.roomy, whole: seesWhole(props.seen, props.bounds) }),
);
</script>
<template>
  <div class="nav glass thick" :class="{ group: parts.has('zoom'), beside: !parts.has('zoom') || short }">
    <MapMinimap v-if="parts.has('mini')" class="above" :layout="layout" :bounds="bounds" :seen="seen" :editable="editable" :focus="focus" @center="emit('center', $event)" />
    <MapZoomBar :percent="percent" :zoom="parts.has('zoom')" @zoom-in="emit('zoomIn')" @zoom-out="emit('zoomOut')" @actual="emit('actual')" @fit="emit('fit')" />
  </div>
</template>
<style scoped>
/* 받침은 내용을 그대로 감싼다: 맞춤 단추 하나면 그 원 그대로, 확대 줄일 때만 안쪽 여백. */
.nav{position:absolute;border-radius:var(--r-pill)}
.nav.group{padding:4px}
.above{position:absolute;right:0;bottom:calc(100% + 6px)}
/* 휴대폰(맞춤 단추 하나)·가로 휴대폰: 미니맵은 줄 왼쪽에 바닥을 맞춰 선다(세로로 쌓으면 지도를 더 가린다). */
.beside .above{right:calc(100% + 6px);bottom:0}
</style>
