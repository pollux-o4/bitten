<script setup lang="ts">
import { computed, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BConfirm from '../surface/BConfirm.vue';
import { type ChannelItem, channelQuota, moved } from './post';

/**
 * Structure: 채널 관리(SHARE-013 8~11). 위는 목록(내가 고칠 수 있는 채널만 바꾸기·지우기, 방장은 순서), 아래는 만들기.
 * remaining: 더 만들 수 있는 개수(null = 방장, 제한 없음). 0이면 만들기 칸 대신 한도 안내. 지우기는 확인을 거친다.
 */
const props = defineProps<{
  channels: readonly ChannelItem[];
  remaining: number | null;
  /** 구성원 한도(안내 문구용). */
  limit: number;
  nameMax: number;
  aboutMax: number;
  /** 방장: 순서 바꾸기. */
  reorder?: boolean;
  busy?: boolean;
  error?: string | undefined;
}>();
const emit = defineEmits<{
  create: [dto: { name: string; about?: string }];
  update: [id: string, dto: { name: string; about?: string }];
  remove: [id: string];
  reorder: [ids: string[]];
}>();
const editing = ref<string>();
const name = ref('');
const about = ref('');
const asking = ref<ChannelItem>();
const quota = computed(() => channelQuota(props.remaining));
const valid = computed(() => {
  const n = [...name.value.trim()].length;
  return n > 0 && n <= props.nameMax && [...about.value.trim()].length <= props.aboutMax;
});
const startEdit = (c: ChannelItem) => {
  editing.value = c.id;
  name.value = c.name;
  about.value = c.about ?? '';
};
const reset = () => {
  editing.value = undefined;
  name.value = '';
  about.value = '';
};
const submit = () => {
  if (!valid.value || props.busy) return;
  const dto = { name: name.value.trim(), ...(about.value.trim() ? { about: about.value.trim() } : {}) };
  if (editing.value) emit('update', editing.value, dto);
  else emit('create', dto);
  reset();
};
const move = (i: number, d: number) =>
  emit(
    'reorder',
    moved(props.channels, i, d).map((c) => c.id),
  );
const confirmRemove = () => {
  if (asking.value) emit('remove', asking.value.id);
  asking.value = undefined;
};
</script>
<template>
  <div class="sheet">
    <p v-if="!channels.length" class="b-meta empty">{{ t('feed.channel.empty') }}</p>
    <ol v-else class="list">
      <li v-for="(c, i) in channels" :key="c.id" class="item" :class="{ on: editing === c.id }">
        <span class="txt"><span class="name" :title="`#${c.name}`">#{{ c.name }}</span><span v-if="c.about" class="about">{{ c.about }}</span></span>
        <span class="acts">
          <template v-if="reorder">
            <BPressButton variant="plain" shape="round" :disabled="i === 0" :label="t('feed.channel.moveUp', { name: c.name })" @click="move(i, -1)"><BIcon name="arrowUp" :size="16" /></BPressButton>
            <BPressButton variant="plain" shape="round" class="down" :disabled="i === channels.length - 1" :label="t('feed.channel.moveDown', { name: c.name })" @click="move(i, 1)"><BIcon name="arrowUp" :size="16" /></BPressButton>
          </template>
          <template v-if="c.editable">
            <BPressButton variant="plain" shape="round" :label="t('feed.channel.edit', { name: c.name })" @click="startEdit(c)"><BIcon name="edit" :size="18" /></BPressButton>
            <BPressButton variant="plain" shape="round" class="del" :label="t('feed.channel.remove', { name: c.name })" @click="asking = c"><BIcon name="trash" :size="18" /></BPressButton>
          </template>
          <!-- 고칠 수 없는 줄도 칸 자리를 지켜 위·아래 버튼 열이 줄마다 같은 자리에 선다 -->
          <template v-else><span class="slot" aria-hidden="true" /><span class="slot" aria-hidden="true" /></template>
        </span>
      </li>
    </ol>
    <form v-if="quota.kind !== 'full' || editing" class="form" @submit.prevent="submit">
      <p class="title">{{ editing ? t('feed.channel.editTitle') : t('feed.channel.create') }}</p>
      <input v-model="name" class="input" :maxlength="nameMax" :aria-label="t('feed.channel.name')" :placeholder="t('feed.channel.name')" />
      <input v-model="about" class="input" :maxlength="aboutMax" :aria-label="t('feed.channel.about')" :placeholder="t('feed.channel.about')" />
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <p v-else-if="!editing && quota.kind === 'open'" class="b-meta">{{ t('feed.channel.remaining', { n: quota.left }) }}</p>
      <div class="row">
        <BPressButton v-if="editing" variant="secondary" @click="reset">{{ t('common.action.cancel') }}</BPressButton>
        <BPressButton variant="primary" :disabled="!valid" :loading="busy" @click="submit">{{ editing ? t('feed.channel.save') : t('feed.channel.createAction') }}</BPressButton>
      </div>
    </form>
    <p v-else class="limit" role="status"><BIcon name="lock" :size="16" />{{ t('feed.channel.limit', { max: limit }) }}</p>
    <Transition name="v-sheet">
      <BConfirm v-if="asking" :title="t('feed.channel.confirmTitle', { name: asking.name })" :body="t('feed.channel.confirmBody')" :action="t('feed.channel.removeAction')" :cancel="t('common.action.cancel')" @confirm="confirmRemove" @cancel="asking = undefined" />
    </Transition>
  </div>
</template>
<style scoped>
.sheet{display:flex;flex-direction:column;gap:16px;min-width:0}
.empty{margin:0}
.list{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.item{display:flex;align-items:center;gap:8px;min-width:0;min-height:var(--touch);padding:4px 0 4px 4px;border-radius:var(--r-control)}
.item.on{background:var(--tile)}
.txt{flex:1;min-width:0;display:flex;flex-direction:column;line-height:var(--lh-tight)}
.name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.about{font-size:var(--fs-footnote);color:var(--ink-muted);overflow-wrap:anywhere}
.acts{flex:none;display:flex}
.slot{width:var(--touch)}
.down :deep(svg){rotate:180deg}
.del{color:var(--danger)}
.form{display:grid;gap:8px}
.title{margin:0;font-weight:700}
.input{min-height:var(--touch);box-sizing:border-box;width:100%;padding:0 12px;border-radius:var(--r-control);border:1px solid var(--control-edge);background:var(--field);color:var(--ink);font:inherit}
.err{margin:0;color:var(--danger);font-size:var(--fs-footnote)}
.row{display:flex;justify-content:flex-end;gap:8px}
.limit{margin:0;display:flex;align-items:center;gap:6px;padding:12px;border-radius:var(--r-control);background:var(--tile);color:var(--ink-muted);font-size:var(--fs-footnote)}
</style>
