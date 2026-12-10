<script setup lang="ts">
import type { OfficialWorkflowDto } from '@bitten/contracts';
import { BGlassTag, BMediaTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { bytes } from '../lib/format';
import { isReceived, localized, missingOf } from '../lib/officialTemplates';
import type { TemplateSort } from '../lib/templateFilter';

/** WF-002 템플릿 카드: 고르는 근거인 그림, 제목, 사실 하나. */
const props = defineProps<{ item: OfficialWorkflowDto; sort: TemplateSort; thumb?: string | undefined }>();
const emit = defineEmits<{ select: [] }>();
const title = computed(() => localized(props.item).title);
const tone = computed(() => (props.item.state === 'update' ? 'tint' : undefined));

/** 카드 아래 한 줄. 날짜·용량으로 정렬하면 그 값(순서의 근거)을 보인다. 그 밖의 우선순위: 업데이트 > 받음 > 유료 API > 빠진 모델 > 분류. */
const fact = computed(() => {
  const i = props.item;
  if (props.sort === 'size' && i.size) return bytes(i.size);
  if (props.sort === 'newest' && i.date) return i.date.replaceAll('-', '. ');
  if (i.state === 'update') return t('official.item.updated');
  if (isReceived(i.state)) return t('official.card.received');
  if (i.api) return t('official.card.apiFact');
  const need = missingOf(i);
  if (need.models.length)
    return need.bytes === undefined
      ? t('official.card.needCount', { count: need.models.length })
      : t('official.card.need', { count: need.models.length, size: bytes(need.bytes) });
  return localized(i).group ?? t('official.item.ready');
});
/** 썸네일 위 유리 배지(있을 때만): 상태가 API 여부보다 앞선다. */
const badge = computed(() => {
  const i = props.item;
  if (i.state === 'update') return t('official.card.update');
  if (isReceived(i.state)) return t('official.card.received');
  if (i.api) return t('official.card.api');
  return undefined;
});
</script>
<template>
  <li class="card">
    <BMediaTile :span="1" :ratio="1" :src="thumb" :alt="title" @select="emit('select')">
      <BGlassTag v-if="badge" class="badge" :data-tone="tone">{{ badge }}</BGlassTag>
    </BMediaTile>
    <!-- 글자는 그림 아래(App Store 카드). 누르는 자리는 그림 하나: 화면 낭독기는 그림 이름으로 제목을 읽는다. -->
    <p class="name" aria-hidden="true">{{ title }}</p>
    <p class="fact" aria-hidden="true" :data-tone="tone">{{ fact }}</p>
  </li>
</template>
<style scoped>
.card{min-width:0;display:grid;align-content:start}
.badge{top:8px;left:8px;bottom:auto;font-size:var(--fs-caption);font-weight:600}
.badge[data-tone=tint]{color:var(--tint-ink)}
/* 타일 그림자가 글자를 덮지 않게 위에 둔다. */
.name,.fact{position:relative;z-index:1}
.name{margin:8px 2px 0;font-weight:600;font-size:var(--fs-footnote);line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.fact{margin:2px 2px 0;font-size:var(--fs-caption);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fact[data-tone=tint]{color:var(--tint-ink);font-weight:600}
</style>
