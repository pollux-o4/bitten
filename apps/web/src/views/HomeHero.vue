<script setup lang="ts">
import type { JobDto } from '@bitten/contracts';
import { BEmpty, BMediaTile, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { altText } from '../lib/format';
import type { GenPort } from '../lib/gen-port';
import type { StageShape } from '../lib/home-layout';
import JobProgressTile from './JobProgressTile.vue';

const props = defineProps<{
  cell: StageShape['result'];
  now: JobDto | undefined;
  latest: GenPort['pictures']['value'][number] | undefined;
  gen: GenPort;
}>();
defineEmits<{ open: [id: string] }>();
const name = computed(() => {
  const j = props.now;
  return j
    ? props.gen.customs.value.find((c) => c.id === j.custom || (!j.custom && c.workflow === j.workflow))?.name
    : undefined;
});
/** 엔진 이름은 고를 엔진이 여럿일 때만 의미가 있다. 1대면 상태 칸 VRAM 줄이 이미 말한다. */
const engine = computed(() =>
  props.now && props.gen.pickable.value.filter((e) => e.state === 'up').length > 1
    ? props.gen.engineLabel(props.now.engine)
    : '',
);
</script>
<template>
  <JobProgressTile v-if="now" :job="now" :name="name" :engine="engine" :preview-url="gen.previewUrl" :cell="cell" :cancel="gen.cancel" />
  <BMediaTile v-else-if="latest" :src="latest.src" :placeholder="latest.thumb" :alt="altText(latest.prompt)" v-bind="{ ...cell, ...(gen.role === 'owner' ? { shareId: latest.id } : {}) }" @select="$emit('open', latest.id)" />
  <BTile v-else data-testid="home-empty" :rows="2" class="empty"><BEmpty icon="photos">{{ t('home.empty.note') }}</BEmpty></BTile>
</template>
<style scoped>
.empty{display:grid}
</style>
