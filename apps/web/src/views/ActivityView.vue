<script setup lang="ts">
import { BEmpty, BThreadList, t } from '@bitten/ui';
import FeedPage from './FeedPage.vue';

/**
 * SHARE-012 활동: 남이 내 그림에 남긴 좋아요·댓글(최신 순). 데이터는 FeedView(useActivity)가 쥐고 여기는 그리기만.
 * 줄을 누르면 그 그림, 아바타·이름은 BThreadList가 그린다(대화 목록과 같은 줄).
 */
defineProps<{
  rows: readonly {
    key: string;
    name: string;
    src?: string | undefined;
    last: string;
    when: string;
    unread: number;
    thumb?: string | undefined;
  }[];
}>();
const emit = defineEmits<{ back: []; open: [key: string] }>();
</script>
<template>
  <FeedPage dock :label="t('activity.list.title')" :title="t('activity.list.title')" :back-label="t('dm.nav.back')" @back="emit('back')">
    <BThreadList :threads="rows" @open="emit('open', $event)">
      <template #empty><BEmpty icon="heart">{{ t('activity.list.empty') }}</BEmpty></template>
    </BThreadList>
  </FeedPage>
</template>
