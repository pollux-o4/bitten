<script setup lang="ts">
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { type AttachItem, bytesLabel, moved } from './post';

/** Structure: 올리기 전 첨부 줄(SHARE-013 4). 칸마다 빼기·앞뒤로 옮기기. 순서가 곧 올리는 순서. */
const list = defineModel<AttachItem[]>({ required: true });
const ICON = { image: 'photos', video: 'film', audio: 'wave', file: 'disk' } as const;
const move = (i: number, d: number) => {
  list.value = moved(list.value, i, d);
};
const drop = (i: number) => {
  list.value = list.value.filter((_, j) => j !== i);
};
</script>
<template>
  <ol class="strip b-scroll-x" :aria-label="t('feed.compose.attachments')">
    <li v-for="(a, i) in list" :key="a.key" class="cell">
      <div class="thumb">
        <img v-if="a.kind === 'image' && a.src" :src="a.src" alt="" />
        <img v-else-if="a.kind === 'video' && a.poster" :src="a.poster" alt="" />
        <span v-else class="kind"><BIcon :name="ICON[a.kind]" :size="22" /><span class="name">{{ a.name }}</span></span>
        <span class="tag"><BIcon v-if="a.kind === 'video'" name="film" :size="12" /><span v-if="a.size !== undefined">{{ bytesLabel(a.size) }}</span></span>
        <BPressButton variant="media" shape="round" class="x" :label="t('feed.compose.remove', { name: a.name ?? String(i + 1) })" @click="drop(i)"><BIcon name="close" :size="14" /></BPressButton>
      </div>
      <div class="foot">
        <BPressButton variant="plain" shape="round" class="mv" :disabled="i === 0" :label="t('feed.compose.moveEarlier')" @click="move(i, -1)"><BIcon name="back" :size="14" /></BPressButton>
        <span class="no" aria-hidden="true">{{ i + 1 }}</span>
        <BPressButton variant="plain" shape="round" class="mv" :disabled="i === list.length - 1" :label="t('feed.compose.moveLater')" @click="move(i, 1)"><BIcon name="chevron" :size="14" /></BPressButton>
      </div>
    </li>
  </ol>
</template>
<style scoped>
.strip{list-style:none;margin:0;padding:2px 0 6px;display:flex;gap:10px;overflow-x:auto;scrollbar-width:thin}
.cell{flex:none;width:96px;display:grid;gap:2px}
.thumb{position:relative;width:96px;aspect-ratio:1;border-radius:var(--r-control);overflow:hidden;background:var(--tile);display:grid;place-items:center}
.thumb img{width:100%;height:100%;object-fit:cover}
.kind{display:grid;justify-items:center;gap:4px;padding:6px;color:var(--ink-muted);min-width:0;max-width:100%}
.name{font-size:var(--fs-footnote);max-width:84px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tag{position:absolute;left:4px;bottom:4px;display:flex;align-items:center;gap:3px;padding:1px 6px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--media-bg) 60%,transparent);color:#fff;font-size:var(--fs-footnote);font-variant-numeric:tabular-nums}
.x{position:absolute;top:0;right:0;padding:0}
.foot{display:flex;align-items:center;justify-content:space-between}
.mv{padding:0;color:var(--ink-muted)}
.no{font-size:var(--fs-footnote);font-weight:600;font-variant-numeric:tabular-nums}
</style>
