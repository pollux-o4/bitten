<script setup lang="ts">
import { BEmpty, BIcon, BListGroup, BListRow, BPressButton, BWell, t } from '@bitten/ui';
import { ref } from 'vue';
import { type HostEntry, hostStatus, normalizeHostUrl } from '../lib/host-book';

// HOST-008: 호스트 바꾸기 목록. 지금 호스트는 지우기 숨김, 상태 점은 RunnableDot 색 규칙을 따른다.
const props = defineProps<{
  hosts: readonly HostEntry[];
  currentUrl: string;
  now?: number;
}>();
const emit = defineEmits<{
  select: [url: string];
  rename: [url: string, label: string];
  remove: [url: string];
}>();

const editingUrl = ref<string>();
const draft = ref('');

const STATUS_KEY = {
  live: 'host.book.live',
  seen: 'host.book.seen',
  ended: 'host.book.ended',
} as const;
const isCurrent = (url: string) => normalizeHostUrl(url) === normalizeHostUrl(props.currentUrl);
const statusOf = (h: HostEntry) => hostStatus(h, props.now ?? Date.now());
const metaOf = (h: HostEntry) => {
  const kind = t(h.kind === 'colab' ? 'host.book.kindColab' : 'host.book.kindPc');
  return `${kind} · ${t(STATUS_KEY[statusOf(h)])}`; // 지금 호스트는 체크 표시(aria-checked)로 알린다
};

function startRename(h: HostEntry) {
  editingUrl.value = h.url;
  draft.value = h.label;
}
function saveRename(url: string) {
  const next = draft.value.trim();
  if (next) emit('rename', url, next);
  editingUrl.value = undefined;
}
</script>
<template>
  <div class="hosts">
    <BListGroup v-if="hosts.length" :title="t('host.book.title')" :count="hosts.length">
      <template v-for="h in hosts" :key="h.url">
        <BListRow
          :title="h.label"
          :meta="metaOf(h)"
          :checked="isCurrent(h.url)"
          @select="!isCurrent(h.url) && emit('select', h.url)"
        >
          <template #lead>
            <BIcon :name="h.kind === 'colab' ? 'cloud' : 'monitor'" :size="20" />
            <span class="hosts__dot" :data-status="statusOf(h)" aria-hidden="true" />
          </template>
          <template #actions>
            <BPressButton shape="round" variant="plain" :label="t('host.book.rename')" @click.stop="startRename(h)">
              <BIcon name="edit" />
            </BPressButton>
            <BPressButton
              v-if="!isCurrent(h.url)"
              shape="round"
              variant="plain"
              :label="t('host.book.remove')"
              @click.stop="emit('remove', h.url)"
            >
              <BIcon name="close" />
            </BPressButton>
            <span v-else class="hosts__slot" aria-hidden="true" />
          </template>
        </BListRow>
        <div v-if="editingUrl === h.url" class="hosts__edit">
          <BWell v-model="draft" :label="t('host.book.rename')" :rows="1" @enter="saveRename(h.url)" />
          <BPressButton variant="primary" :disabled="!draft.trim()" @click="saveRename(h.url)">{{ t('host.book.save') }}</BPressButton>
        </div>
      </template>
    </BListGroup>
    <BEmpty v-else icon="chip" size="inline">{{ t('host.book.empty') }}</BEmpty>
  </div>
</template>
<style scoped>
.hosts{display:grid;gap:var(--gap-tile)}
/* 기기 아이콘 모서리의 상태 점(접속 표시 패턴). 바탕색 테두리로 아이콘과 떼어 보인다 */
.hosts__dot{position:absolute;right:-3px;bottom:-3px;width:10px;height:10px;border-radius:50%;box-sizing:content-box;border:2px solid var(--canvas);background:var(--ink-muted)}
/* 지금 호스트는 지우기가 없어도 줄마다 단추 열이 같은 자리에 오게 자리만 남긴다 */
.hosts__slot{flex:none;width:var(--touch)}
.hosts__dot[data-status='live']{background:var(--success)}
.hosts__dot[data-status='ended']{background:var(--danger)}
.hosts__edit{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:var(--gap-tile);padding:6px var(--pad-tile)}
</style>
