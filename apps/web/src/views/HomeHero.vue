<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BEmpty, BMediaTile, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { altText } from '../lib/format';
import type { GenPort } from '../lib/gen-port';
import type { StageShape } from '../lib/home-layout';
import JobProgressTile from './JobProgressTile.vue';

/**
 * 홈 결과 칸: 한 자리, 세 상태(State) — 만드는 중 → 마지막 그림 → 빈 칸.
 * 자리는 계정(방장·참여자)과 그림 유무에 따라 바뀌지 않는다. 무엇을 담을지만 고른다.
 * 계정마다 다른 데이터(그림 출처·미리보기 주소·공유 id)는 GenPort가 감춘다.
 */
const props = defineProps<{
  /** 칸 모양은 부모(stageShape)가 정해 넘긴다. */
  cell: StageShape['result'];
  now: JobDto | undefined;
  latest: GenPort['pictures']['value'][number] | undefined;
  gen: GenPort;
}>();
defineEmits<{ open: [id: string] }>();
/** 진행 칸 제목 = 실행한 워크플로 이름(내 작업만, 남의 것은 상태 칸이 누가·단계만). */
const name = computed(() => {
  const j = props.now;
  return j
    ? props.gen.customs.value.find((c) => c.id === j.custom || (!j.custom && c.workflow === j.workflow))?.name
    : undefined;
});
/** 엔진 이름은 고를 엔진이 여럿일 때만 의미가 있다. 1대면 상태 칸 VRAM 줄이 이미 말한다. */
const engine = computed(() =>
  props.now && props.gen.engines.value.filter((e) => e.state === 'up').length > 1
    ? props.gen.engineLabel(props.now.engine)
    : '',
);
</script>
<template>
  <JobProgressTile v-if="now" :job="now" :name="name" :engine="engine" :preview-url="gen.previewUrl" :cell="cell" />
  <BMediaTile v-else-if="latest" :src="latest.src" :placeholder="latest.thumb" :alt="altText(latest.prompt)" v-bind="{ ...cell, ...(gen.role === 'owner' ? { shareId: latest.id } : {}) }" @select="$emit('open', latest.id)" />
  <BTile v-else data-testid="home-empty" :rows="2" class="empty"><BEmpty icon="photos">{{ t('home.empty.note') }}</BEmpty></BTile>
</template>
<style scoped>
.empty{display:grid}
</style>
