<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BEmpty, BMediaTile, BTile, t } from '@bitten/ui';
import { altText } from '../lib/format';
import type { GenPort } from '../lib/gen-port';
import JobProgressTile from './JobProgressTile.vue';

/**
 * 홈 결과 칸: 한 자리, 세 상태(State) — 만드는 중 → 마지막 그림 → 빈 칸.
 * 자리는 계정(방장·참여자)과 그림 유무에 따라 바뀌지 않는다. 무엇을 담을지만 고른다.
 * 계정마다 다른 데이터(그림 출처·미리보기 주소·공유 id)는 GenPort가 감춘다.
 */
defineProps<{ now: JobDto | undefined; latest: GenPort['pictures']['value'][number] | undefined; gen: GenPort }>();
defineEmits<{ open: [id: string] }>();
</script>
<template>
  <JobProgressTile v-if="now" :job="now" :engine="gen.engineLabel(now.engine)" :preview-url="gen.previewUrl" />
  <BMediaTile v-else-if="latest" :rows="2" :src="latest.src" :placeholder="latest.thumb" :alt="altText(latest.prompt)" v-bind="gen.role === 'owner' ? { shareId: latest.id } : {}" @select="$emit('open', latest.id)" />
  <BTile v-else data-testid="home-empty" :rows="2" class="empty"><BEmpty icon="photos">{{ t('home.empty.note') }}</BEmpty></BTile>
</template>
<style scoped>
.empty{display:grid}
</style>
