<script setup lang="ts">
import { computed, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useOverflow } from '../measure/size';
import BAttachmentView from './BAttachmentView.vue';
import BAvatarRing from './BAvatarRing.vue';
import BReactionBar from './BReactionBar.vue';
import BSensitiveVeil from './BSensitiveVeil.vue';
import { type AttachItem, splitAttachments } from './post';

/**
 * Structure: 게시물(SHARE-013). 머리(사람·때·채널·고정) → 넘기는 칸(이미지·영상) → 오디오·파일 줄 → 반응 → 본문.
 * 첨부가 없으면 본문이 머리 바로 아래 크게. 민감 표시는 첨부 전체를 한 번에 가린다.
 */
const props = defineProps<{
  name: string;
  when: string;
  avatar?: string | undefined;
  badge?: string | undefined;
  channel?: string | undefined;
  pinned?: boolean | undefined;
  body?: string | undefined;
  attachments: readonly AttachItem[];
  sensitive?: boolean | undefined;
  likes?: number;
  comments?: number;
}>();
const liked = defineModel<boolean>('liked', { default: false });
const saved = defineModel<boolean>('saved', { default: false });
const emit = defineEmits<{ open: []; profile: [] }>();
const parts = computed(() => splitAttachments(props.attachments));
const at = ref(0);
const track = ref<HTMLElement>();
const onScroll = () => {
  const el = track.value;
  if (el) at.value = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
};
const step = (d: number) => {
  const el = track.value;
  if (el) el.scrollTo({ left: (at.value + d) * el.clientWidth, behavior: 'smooth' });
};
const open = ref(false);
const text = ref<HTMLElement>();
const { over } = useOverflow(text);
const hearts = computed(() => (props.likes ?? 0) + (liked.value ? 1 : 0));
</script>
<template>
  <article class="post" :aria-label="name">
    <header class="head">
      <BPressButton variant="plain" class="who" @click="emit('profile')">
        <BAvatarRing :name="name" :src="avatar" />
        <span class="txt">
          <span class="line"><span class="name">{{ name }}</span><span class="dot" aria-hidden="true">•</span><span class="when">{{ when }}</span></span>
          <span v-if="pinned || channel || badge" class="sub">
            <span v-if="pinned" class="pin"><BIcon name="star" :size="12" filled />{{ t('feed.post.pinned') }}</span>
            <span v-if="channel" class="chan">#{{ channel }}</span>
            <span v-else-if="badge">{{ badge }}</span>
          </span>
        </span>
      </BPressButton>
      <BPressButton variant="plain" shape="round" :label="t('feed.post.options')" @click="emit('open')"><BIcon name="more" /></BPressButton>
    </header>
    <template v-if="body && !attachments.length">
      <p ref="text" class="lead" :class="{ open }">{{ body }}</p>
      <BPressButton v-if="over && !open" variant="plain" class="more lead-more" @click="open = true">{{ t('feed.post.moreText') }}</BPressButton>
    </template>
    <BSensitiveVeil v-if="attachments.length" :on="sensitive" class="media">
      <div v-if="parts.slides.length" class="stage">
        <div ref="track" class="track b-scroll-x" @scroll.passive="onScroll">
          <div v-for="a in parts.slides" :key="a.key" class="slide"><BAttachmentView :item="a" /></div>
        </div>
        <template v-if="parts.slides.length > 1">
          <span class="count">{{ t('feed.attach.position', { at: Math.min(at + 1, parts.slides.length), n: parts.slides.length }) }}</span>
          <BPressButton v-if="at > 0" variant="media" shape="round" class="nav prev" :label="t('feed.attach.prev')" @click="step(-1)"><BIcon name="back" :size="16" /></BPressButton>
          <BPressButton v-if="at < parts.slides.length - 1" variant="media" shape="round" class="nav next" :label="t('feed.attach.next')" @click="step(1)"><BIcon name="chevron" :size="16" /></BPressButton>
        </template>
      </div>
      <div v-if="parts.rows.length" class="rows"><BAttachmentView v-for="a in parts.rows" :key="a.key" :item="a" /></div>
    </BSensitiveVeil>
    <BReactionBar v-model:liked="liked" v-model:saved="saved" class="acts" :likes="hearts" :comments="comments ?? 0" @comment="emit('open')" />
    <div class="body">
      <p v-if="body && attachments.length" ref="text" class="text" :class="{ open }"><b>{{ name }}</b> {{ body }}</p>
      <BPressButton v-if="body && attachments.length && over && !open" variant="plain" class="more" @click="open = true">{{ t('feed.post.moreText') }}</BPressButton>
      <BPressButton v-if="comments" variant="plain" class="more" @click="emit('open')">{{ t('feed.post.commentsAll', { n: comments }) }}</BPressButton>
    </div>
  </article>
</template>
<style scoped>
.post{display:flex;flex-direction:column;min-width:0;padding-bottom:16px;container-type:inline-size}
.head{display:flex;align-items:center;gap:4px;padding:8px 2px 8px 12px;min-width:0}
.who{flex:1;min-width:0;min-height:0;padding:0;border:0;justify-content:flex-start;gap:10px;font-weight:400;text-align:left}
.txt{min-width:0;display:flex;flex-direction:column;gap:1px;line-height:var(--lh-tight)}
.line{display:flex;align-items:baseline;gap:4px;min-width:0;font-size:var(--fs-caption)}
.name{font-weight:650;color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dot,.when{flex:none;color:var(--ink-muted)}
.sub{display:flex;align-items:center;gap:8px;min-width:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.pin{flex:none;display:inline-flex;align-items:center;gap:3px;color:var(--tint-ink);font-weight:600}
.chan{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lead{margin:2px 12px 6px;padding:0;font-size:var(--fs-body);line-height:1.5;white-space:pre-line;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;line-clamp:8;overflow:hidden}
.media{display:flex;flex-direction:column;gap:8px}
.stage{position:relative;aspect-ratio:4/5;background:var(--media-bg);overflow:hidden}
.track{display:flex;width:100%;height:100%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}
.track::-webkit-scrollbar{display:none}
.slide{flex:0 0 100%;height:100%;scroll-snap-align:center;display:grid}
.count{position:absolute;top:10px;right:10px;padding:2px 8px;border-radius:var(--r-pill);background:color-mix(in srgb,var(--media-bg) 60%,transparent);color:#fff;font-size:var(--fs-footnote);font-variant-numeric:tabular-nums}
.nav{position:absolute;top:50%;translate:0 -50%;display:none}
.prev{left:8px}.next{right:8px}
@media (hover:hover){.nav{display:inline-flex}}
.rows{display:grid;gap:6px;padding:0 12px}
.acts{padding:4px 4px 0}
.body{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:0 12px}
.text{margin:0;font-size:var(--fs-caption);white-space:pre-line;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;overflow-wrap:anywhere;line-height:1.45}
.text b{font-weight:650}
.open{display:block;-webkit-line-clamp:unset;line-clamp:none}
.more{padding:0;border:0;min-height:0;min-width:0;justify-content:flex-start;color:var(--ink-muted);font-size:var(--fs-caption);font-weight:500}
.lead-more{align-self:flex-start;margin:0 12px 6px}
@container (min-width:480px){.stage{border-radius:var(--r-photo)}.head{padding-left:2px}.body,.rows{padding-left:2px;padding-right:2px}.lead,.lead-more{margin-left:2px;margin-right:2px}.acts{padding:4px 0 0}}
</style>
