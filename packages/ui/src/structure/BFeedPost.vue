<script setup lang="ts">
import { computed, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import { useOverflow } from '../measure/size';
import BAvatarRing from './BAvatarRing.vue';
import BHeartBurst from './BHeartBurst.vue';
import BReactionBar from './BReactionBar.vue';
import BSensitiveVeil from './BSensitiveVeil.vue';

/**
 * Structure: 피드 게시물 한 장(인스타 문법). 머리(사람 · 때, 배지/리믹스 출처, 옵션) → 4:5 그림(더블탭 하트)
 * → 반응 줄(수 옆) → 캡션(굵은 이름 + 글, 두 줄 넘치면 「더 보기」) → 「댓글 N개 모두 보기」.
 * likes = 나 말고 누른 사람 수. 하트·저장 켜짐은 부모 v-model. 좁으면 그림이 가장자리까지, 넓으면 둥근 카드.
 */
const props = defineProps<{
  name: string;
  when: string;
  src?: string | undefined;
  alt?: string;
  badge?: string | undefined;
  caption?: string | undefined;
  likes?: number;
  comments?: number;
  remixOf?: string | undefined;
  /** 그 사람이 고른 아바타 그림 주소. */
  avatar?: string | undefined;
  /** SHARE-006 5a: 민감한 콘텐츠(흐리게 가림). */
  sensitive?: boolean | undefined;
}>();
const liked = defineModel<boolean>('liked', { default: false });
const saved = defineModel<boolean>('saved', { default: false });
const emit = defineEmits<{ remix: []; open: []; profile: [] }>();
const play = ref(0);
const tap = () => {
  liked.value = true;
  play.value += 1;
};
const hearts = computed(() => (props.likes ?? 0) + (liked.value ? 1 : 0));
const open = ref(false);
const cap = ref<HTMLElement>();
const { over } = useOverflow(cap);
</script>
<template>
  <article class="post" :aria-label="name">
    <header class="head">
      <BPressButton variant="plain" class="who" @click="emit('profile')">
        <BAvatarRing :name="name" :src="avatar" />
        <span class="txt">
          <span class="line"><span class="name">{{ name }}</span><span class="dot" aria-hidden="true">•</span><span class="when">{{ when }}</span></span>
          <span v-if="remixOf" class="sub"><BIcon name="repost" :size="12" />{{ t('feed.post.remixOf', { name: remixOf }) }}</span>
          <span v-else-if="badge" class="sub">{{ badge }}</span>
        </span>
      </BPressButton>
      <BPressButton variant="plain" shape="round" :label="t('feed.post.options')" @click="emit('open')"><BIcon name="more" /></BPressButton>
    </header>
    <div class="pic" @dblclick="tap">
      <BSensitiveVeil v-if="src" :on="sensitive"><img :src="src" :alt="alt ?? ''" draggable="false" loading="lazy" decoding="async" /></BSensitiveVeil>
      <span v-else class="b-meta">{{ t('gallery.shelf.cannotOpen') }}</span>
      <BHeartBurst :play="play" />
    </div>
    <BReactionBar v-model:liked="liked" v-model:saved="saved" class="acts" :likes="hearts" :comments="comments ?? 0" :remixable="!!caption" @remix="emit('remix')" @comment="emit('open')" />
    <div class="body">
      <div v-if="caption" class="cap">
        <p ref="cap" class="text" :class="{ open }"><b>{{ name }}</b> {{ caption }}</p>
        <BPressButton v-if="over && !open" variant="plain" class="more" @click="open = true">{{ t('feed.post.moreText') }}</BPressButton>
      </div>
      <p v-else class="b-meta">{{ t('gallery.shared.noSettings') }}</p>
      <BPressButton v-if="comments" variant="plain" class="all" @click="emit('open')">{{ t('feed.post.commentsAll', { n: comments }) }}</BPressButton>
    </div>
  </article>
</template>
<style scoped>
.post{display:flex;flex-direction:column;padding-bottom:16px;container-type:inline-size}
.head{display:flex;align-items:center;gap:4px;padding:8px 2px 8px 12px;min-width:0}
.who{flex:1;min-width:0;min-height:0;padding:0;border:0;justify-content:flex-start;gap:10px;font-weight:400;text-align:left}
.txt{min-width:0;display:flex;flex-direction:column;gap:1px;line-height:var(--lh-tight)}
.line{display:flex;align-items:baseline;gap:4px;min-width:0;font-size:var(--fs-caption)}
.name{font-weight:650;color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dot,.when{flex:none;color:var(--ink-muted)}
.sub{display:flex;align-items:center;gap:4px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.pic{position:relative;aspect-ratio:4/5;background:var(--media-bg);display:grid;place-items:center;overflow:hidden;user-select:none;touch-action:manipulation}
.pic img{width:100%;height:100%;object-fit:cover;display:block}
.acts{padding:4px 4px 0}
.body{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:0 12px}
.body p{margin:0}
.cap{width:100%;font-size:var(--fs-caption)}
.text{margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;overflow-wrap:anywhere;line-height:1.45}
.text.open{display:block;-webkit-line-clamp:unset;line-clamp:none}
.text b{font-weight:650}
.more,.all{padding:0;border:0;min-height:0;color:var(--ink-muted);font-size:var(--fs-caption);font-weight:500}
@container (min-width:480px){.pic{border-radius:var(--r-photo);outline:1px solid color-mix(in srgb,var(--ink) 8%,transparent);outline-offset:-1px}.head{padding-left:2px}.body{padding:0 2px}.acts{padding:4px 0 0}}
</style>
