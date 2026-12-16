<script setup lang="ts">
import { BBentoGrid, BMediaTile, BSkeleton, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { altText } from '../lib/format';
import ListEnd from './ListEnd.vue';

/** SHARE-009 2: 생성 풀 전체에서 한 장. 불러오는 중과 비어 있음을 가른다(빈 줄로 속이지 않게). */
const props = defineProps<{
  photos: readonly { id: string; prompt: string }[];
  loading: boolean;
  thumb: (id: string) => string;
}>();
const emit = defineEmits<{ pick: [id: string] }>();
// 풀이 수천 장이어도 칸은 한 쪽씩만 만들고 끝에 닿으면 더한다(DOM·썸네일 요청이 풀 크기에 비례하지 않게).
const PAGE = 60;
const limit = ref(PAGE);
const shown = computed(() => props.photos.slice(0, limit.value));
</script>
<template>
  <BSkeleton v-if="!photos.length && loading" kind="grid" ratio="1" :rows="3" :label="t('profile.edit.galleryLoading')" />
  <p v-else-if="!photos.length" class="b-meta empty">{{ t('profile.edit.galleryEmpty') }}</p>
  <BBentoGrid v-else photos class="pool">
    <BMediaTile v-for="p in shown" :key="p.id" :span="1" :ratio="1" :src="thumb(p.id)" :alt="altText(p.prompt)" @select="emit('pick', p.id)" />
  </BBentoGrid>
  <ListEnd v-if="photos.length" kind="grid" ratio="1" :state="photos.length > limit ? 'idle' : 'done'" @more="limit += PAGE" />
</template>
<style scoped>
.empty{margin:0;padding:24px 14px;text-align:center}
.pool.b-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
</style>
