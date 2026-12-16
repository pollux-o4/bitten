<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import BComposer from '../control/BComposer.vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BAvatarRing from './BAvatarRing.vue';
import BReactionBar from './BReactionBar.vue';
import BSensitiveVeil from './BSensitiveVeil.vue';

/**
 * Structure: 게시물 상세(인스타 상세 문법). 넓으면 그림 왼쪽 · 대화 오른쪽, 좁으면 그림은 피드에 두고 대화만(댓글 시트).
 * 오른쪽: 머리(사람·옵션) → 캡션을 첫 댓글처럼 → 댓글 목록(넘치면 이 칸만 스크롤) → 반응 줄 · 하트 수 · 때 → 댓글 쓰기.
 * 댓글은 부모가 갖고, 여기는 쓴 글을 comment로 올린다(빈 글은 막는다).
 */
const props = defineProps<{
  name: string;
  when: string;
  src?: string | undefined;
  alt?: string;
  badge?: string | undefined;
  caption?: string | undefined;
  likes?: number;
  avatar?: string | undefined;
  comments: readonly {
    id: string;
    who: string;
    text: string;
    when: string;
    avatar?: string | undefined;
    removable?: boolean;
  }[];
  /** 댓글 글자 상한(SHARE-010). */
  max?: number;
  busy?: boolean;
  removable?: boolean;
  /** SHARE-006 5a. */
  sensitive?: boolean | undefined;
}>();
const liked = defineModel<boolean>('liked', { default: false });
const saved = defineModel<boolean>('saved', { default: false });
const emit = defineEmits<{ remix: []; remove: []; comment: [text: string]; uncomment: [id: string] }>();
const hearts = computed(() => (props.likes ?? 0) + (liked.value ? 1 : 0));
const list = ref<HTMLElement>();
const composer = ref<InstanceType<typeof BComposer>>();
const post = async (text: string) => {
  emit('comment', text);
  await nextTick();
  list.value?.scrollTo({ top: list.value.scrollHeight, behavior: 'smooth' });
};
</script>
<template>
  <div class="detail">
    <div class="frame">
    <div class="pic">
      <BSensitiveVeil v-if="src" :on="sensitive"><img :src="src" :alt="alt ?? ''" draggable="false" /></BSensitiveVeil>
    </div>
    <section class="side" :aria-label="name">
      <header class="head" :class="{ tools: removable }">
        <BAvatarRing :name="name" :src="avatar" />
        <span class="who"><span class="name">{{ name }}</span><span v-if="badge" class="sub">{{ badge }}</span></span>
        <BPressButton v-if="removable" variant="plain" class="remove" @click="emit('remove')">{{ t('gallery.shared.remove') }}</BPressButton>
      </header>
      <ol ref="list" class="talk b-scroll-y">
        <li v-if="caption" class="c">
          <BAvatarRing :name="name" :src="avatar" ring="none" />
          <p><b>{{ name }}</b> {{ caption }}<span class="meta">{{ when }}</span></p>
        </li>
        <li v-for="c in comments" :key="c.id" class="c">
          <BAvatarRing :name="c.who" :src="c.avatar" ring="none" />
          <p><b>{{ c.who }}</b> {{ c.text }}<span class="meta">{{ c.when }}<BPressButton v-if="c.removable" variant="plain" class="drop" @click="emit('uncomment', c.id)">{{ t('feed.comment.remove') }}</BPressButton></span></p>
        </li>
        <li v-if="!comments.length" class="empty b-meta">{{ t('feed.comment.empty') }}</li>
      </ol>
      <div class="foot">
        <BReactionBar v-model:liked="liked" v-model:saved="saved" :remixable="!!caption" @remix="emit('remix')" @comment="composer?.focus()" />
        <p v-if="hearts" class="hearts">{{ t('feed.post.likes', { n: hearts }) }}</p>
        <p class="meta">{{ when }}</p>
        <BComposer ref="composer" class="compose" :label="t('feed.comment.placeholder')" :send="t('feed.comment.post')" :max="max ?? 300" :busy="!!busy" @send="post" />
      </div>
    </section>
    </div>
  </div>
</template>
<style scoped>
.detail{height:100%;min-height:0}
.frame{display:grid;height:100%}
.pic{display:none;background:var(--p-black);place-items:center;overflow:hidden}
.pic img{width:100%;height:100%;object-fit:contain;display:block}
.side{display:flex;flex-direction:column;min-height:0;height:100%}
.head{display:none;align-items:center;gap:10px;padding:12px 12px 10px;border-bottom:1px solid var(--tile-edge)}
/* 좁으면 캡션 줄이 머리를 대신한다. 내릴 수 있을 때만 단추를 남긴다. */
.head.tools{display:flex;justify-content:flex-end;padding:0 8px;border:0}
.head.tools>:not(.remove){display:none}
.who{flex:1;min-width:0;display:flex;flex-direction:column;line-height:var(--lh-tight)}
.name{font-weight:650;font-size:var(--fs-caption);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sub{color:var(--ink-muted);font-size:var(--fs-footnote)}
.remove{color:var(--danger);font-size:var(--fs-caption)}
.talk{flex:1;margin:0;padding:12px;list-style:none;display:flex;flex-direction:column;gap:16px;min-height:120px}
.c{display:flex;gap:10px;align-items:flex-start}
.c p{margin:0;font-size:var(--fs-caption);line-height:1.45;overflow-wrap:anywhere}
.c b{font-weight:650}
.meta{display:block;margin-top:4px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.empty{padding:24px 0;text-align:center}
.foot{border-top:1px solid var(--tile-edge);padding:4px 8px 8px}
.foot>p{margin:0 6px}
.hearts{font-weight:650;font-size:var(--fs-caption);font-variant-numeric:tabular-nums}
.compose{margin-top:8px;padding-top:8px;border-top:1px solid var(--tile-edge)}
.drop{min-height:0;padding:0 0 0 10px;border:0;color:var(--ink-muted);font-size:var(--fs-footnote)}
@media (min-width:720px){
  /* 그림 칸은 4:5 그대로(검은 띠 없음): 높이를 정하고 너비를 거기서 낸다. 화면이 좁으면 높이를 줄인다. */
  .frame{--h:min(86dvh,760px,(100vw - 96px - 380px)*1.25);grid-template-columns:calc(var(--h)*.8) 380px;height:var(--h)}
  .pic{display:grid;height:100%}
  .pic img{object-fit:cover}
  .head,.head.tools{display:flex;justify-content:flex-start;padding:12px 56px 10px 12px;border-bottom:1px solid var(--tile-edge)}
  .head.tools>:not(.remove){display:flex}
}
</style>
