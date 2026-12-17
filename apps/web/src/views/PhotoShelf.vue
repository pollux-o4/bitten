<script setup lang="ts">
import { BBentoGrid, BEmpty, BGlassTag, BMediaTile, BTile, type IconName, t } from '@bitten/ui';
import { toRef } from 'vue';
import { usePhotoList } from '../lib/photo-list';
import { author, type Photo, type PhotoSource } from '../lib/photo-source';
import ShelfPhase from './ShelfPhase.vue';

/**
 * 사진 목록·보기 한 부품: 데이터는 소스(Strategy)가, 상태 갈래는 usePhotoList가 정한다(UI-012).
 * 쓰는 곳: 비밀 폴더(열림). 갤러리 격자는 GalleryView(역할 포트). 잠김 칸의 입력은 부르는 쪽이 #locked로 넣는다.
 */
const props = defineProps<{ source: PhotoSource; empty: string; icon: IconName }>();
const emit = defineEmits<{ select: [photo: Photo, src: string] }>();
const { phase, items, srcs, reload } = usePhotoList(toRef(props, 'source'));
defineExpose({ reload, items });
</script>
<template>
  <div class="shelf" :aria-busy="phase === 'loading'">
    <ShelfPhase v-if="phase !== 'ready'" :phase="phase" @retry="reload">
      <template #locked><slot name="locked" /></template>
    </ShelfPhase>
    <BEmpty v-else-if="!items.length && empty" :icon="icon">{{ empty }}</BEmpty>
    <BBentoGrid v-else photos>
      <template v-for="p in items" :key="p.id">
        <BMediaTile v-if="srcs[p.id]" :span="1" :ratio="1" :src="srcs[p.id] ?? undefined" :alt="p.alt" :sensitive="p.sensitive" @select="emit('select', p, srcs[p.id] ?? '')">
          <BGlassTag v-if="p.by !== undefined || p.removable !== undefined" class="by">{{ author(p).label }}</BGlassTag>
        </BMediaTile>
        <BTile v-else :span="1" class="gone" role="status">{{ t('gallery.shelf.cannotOpen') }}</BTile>
      </template>
    </BBentoGrid>
  </div>
</template>
<style scoped>
.by{max-width:calc(100% - 20px);box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gone{aspect-ratio:1;display:grid;place-items:center;text-align:center;font-size:var(--fs-footnote);color:var(--ink-muted);padding:8px}
</style>
