<script setup lang="ts">
import { computed, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BAvatarRing from './BAvatarRing.vue';
import BClampText from './BClampText.vue';
import BHeartBurst from './BHeartBurst.vue';
import BReactionBar from './BReactionBar.vue';

/**
 * Structure: 피드 게시물 한 장. 머리(사람·배지·때·리믹스 출처·내리기) → 4:5 그림(더블탭 하트) → 반응 줄 → 하트 수·프롬프트.
 * likes = 나 말고 누른 사람 수. 하트·저장 켜짐은 부모가 v-model로 갖는다.
 */
const props = defineProps<{
  name: string;
  when: string;
  src?: string | undefined;
  alt?: string;
  badge?: string | undefined;
  prompt?: string | undefined;
  likes?: number;
  remixOf?: string | undefined;
  removable?: boolean;
}>();
const liked = defineModel<boolean>('liked', { default: false });
const saved = defineModel<boolean>('saved', { default: false });
const emit = defineEmits<{ remix: []; remove: [] }>();
const play = ref(0);
const tap = () => {
  liked.value = true;
  play.value += 1;
};
const hearts = computed(() => (props.likes ?? 0) + (liked.value ? 1 : 0));
</script>
<template>
  <article class="post" :aria-label="name">
    <header class="head">
      <BAvatarRing :name="name" />
      <span class="who">
        <span class="line">
          <span class="name">{{ name }}</span>
          <span v-if="badge" class="badge">{{ badge }}</span>
          <span class="b-meta when">{{ when }}</span>
        </span>
        <span v-if="remixOf" class="b-meta from"><BIcon name="sparkles" :size="12" />{{ t('feed.post.remixOf', { name: remixOf }) }}</span>
      </span>
      <BPressButton v-if="removable" variant="plain" shape="round" :label="t('gallery.shared.remove')" @click="emit('remove')"><BIcon name="trash" /></BPressButton>
    </header>
    <div class="pic" @dblclick="tap">
      <img v-if="src" :src="src" :alt="alt ?? ''" draggable="false" />
      <span v-else class="b-meta">{{ t('gallery.shelf.cannotOpen') }}</span>
      <BHeartBurst :play="play" />
    </div>
    <BReactionBar v-model:liked="liked" v-model:saved="saved" class="acts" :remixable="!!prompt" @remix="emit('remix')" />
    <div class="body">
      <p v-if="hearts" class="hearts">{{ t('feed.post.likes', { n: hearts }) }}</p>
      <BClampText v-if="prompt" :text="prompt" />
      <p v-else class="b-meta">{{ t('gallery.shared.noSettings') }}</p>
    </div>
  </article>
</template>
<style scoped>
.post{display:flex;flex-direction:column;padding-bottom:12px;border-bottom:1px solid var(--tile-edge)}
.head{display:flex;align-items:center;gap:10px;padding:10px 4px 10px 12px;min-width:0}
.who{flex:1;min-width:0;display:flex;flex-direction:column;line-height:var(--lh-tight)}
.line{display:flex;align-items:baseline;gap:6px;min-width:0}
.name{font-weight:650;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{flex:none;padding:0 7px;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);font-size:var(--fs-footnote);font-weight:700}
.when{flex:none}
.from{display:flex;align-items:center;gap:4px}
.pic{position:relative;aspect-ratio:4/5;background:var(--media-bg);display:grid;place-items:center;overflow:hidden;user-select:none;touch-action:manipulation}
.pic img{width:100%;height:100%;object-fit:cover;display:block}
.acts{padding:4px 6px 0}
.body{display:flex;flex-direction:column;gap:4px;padding:0 12px}
.body p{margin:0}
.hearts{font-weight:700;font-variant-numeric:tabular-nums}
</style>
