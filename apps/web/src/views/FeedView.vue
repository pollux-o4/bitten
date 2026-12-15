<script setup lang="ts">
import { BClampText, BEmpty, BIcon, BPressButton, t } from '@bitten/ui';
import { computed, reactive, ref } from 'vue';
import { ago } from '../lib/format';
import { author, type Photo, photoPrompt, sharedSource, usePhotoList } from '../lib/photo-source';
import { sharedGalleryApi } from '../lib/share-api';

/**
 * SHARE-006 피드: 서클이 올린 그림을 한 장씩 크게 보는 세로 피드(갤러리 격자와 따로).
 * 목록·상태 갈래는 usePhotoList(UI-012). 좋아요·저장은 아직 계약이 없어 이 화면 안 상태만 바뀐다.
 */
const props = defineProps<{ side: keyof typeof sharedGalleryApi }>();
const emit = defineEmits<{ remix: [prompt: string]; remove: [photo: Photo] }>();
const api = computed(() => sharedGalleryApi[props.side]);
const source = computed(() => sharedSource(api.value));
const { phase, items, srcs, reload } = usePhotoList(source);

/** 서클 줄: 올린 사람마다 한 번, 최근 올린 순. */
const circle = computed(() => {
  const seen = new Map<string, ReturnType<typeof author>>();
  for (const p of items.value) {
    const a = author(p);
    if (!seen.has(a.key)) seen.set(a.key, a);
  }
  return [...seen.values()];
});
const HUES = 4;
const hue = (key: string) => ([...key].reduce((n, c) => n + (c.codePointAt(0) ?? 0), 0) + key.length) % HUES;

const liked = reactive(new Set<string>());
const saved = reactive(new Set<string>());
const burst = ref<string>();
const like = (id: string, on = !liked.has(id)) => (on ? liked.add(id) : liked.delete(id));
const tap = (id: string) => {
  like(id, true);
  burst.value = undefined;
  requestAnimationFrame(() => (burst.value = id));
};
defineExpose({ reload });
</script>
<template>
  <div class="feed" :aria-busy="phase === 'loading'">
    <BEmpty v-if="phase === 'loading'" icon="photos">{{ t('gallery.shelf.loading') }}</BEmpty>
    <BEmpty v-else-if="phase === 'closed'" icon="lock" :title="t('gallery.shelf.closed')">{{ t('gallery.shelf.closedNote') }}</BEmpty>
    <BEmpty v-else-if="phase === 'failed'" icon="cloud" :title="t('gallery.shelf.failed')">
      <template #action><BPressButton variant="secondary" @click="reload">{{ t('share.join.retry') }}</BPressButton></template>
    </BEmpty>
    <BEmpty v-else-if="!items.length" icon="photos">{{ t('gallery.shared.empty') }}</BEmpty>
    <template v-else>
      <ul class="circle b-scroll-x" :aria-label="t('feed.circle.label')">
        <li v-for="a in circle" :key="a.key" class="member">
          <span class="ring"><span class="face" :class="[`h${hue(a.key)}`]" aria-hidden="true">{{ a.label.slice(0, 1) }}</span></span>
          <span class="mname">{{ a.label }}</span>
        </li>
      </ul>

      <article v-for="p in items" :key="p.id" class="post" :aria-label="author(p).label">
        <header class="head">
          <span class="ava" :class="[`h${hue(author(p).key)}`]" aria-hidden="true">{{ author(p).label.slice(0, 1) }}</span>
          <span class="who">
            <span class="name">{{ author(p).label }}</span>
            <span v-if="author(p).kind === 'host'" class="badge">{{ t('gallery.shelf.host') }}</span>
            <span class="b-meta">{{ ago(p.createdAt) }}</span>
          </span>
          <BPressButton v-if="p.removable" variant="plain" shape="round" :label="t('gallery.shared.remove')" @click="emit('remove', p)"><BIcon name="trash" /></BPressButton>
        </header>

        <div class="pic" @dblclick="tap(p.id)">
          <img v-if="srcs[p.id]" :src="srcs[p.id] ?? undefined" :alt="p.alt" draggable="false" />
          <span v-else class="b-meta gone">{{ t('gallery.shelf.cannotOpen') }}</span>
          <span v-if="burst === p.id" class="burst" aria-hidden="true"><BIcon name="heart" filled :size="96" /></span>
        </div>

        <div class="acts">
          <BPressButton variant="plain" shape="round" :class="{ on: liked.has(p.id) }" :label="t('feed.post.like')" :aria-pressed="liked.has(p.id)" @click="like(p.id)">
            <BIcon name="heart" :filled="liked.has(p.id)" />
          </BPressButton>
          <BPressButton variant="plain" shape="round" :label="t('feed.post.remix')" :disabled="!photoPrompt(p)" @click="emit('remix', photoPrompt(p) ?? '')">
            <BIcon name="sparkles" />
          </BPressButton>
          <span class="grow" />
          <BPressButton variant="plain" shape="round" :class="{ kept: saved.has(p.id) }" :label="t('feed.post.save')" :aria-pressed="saved.has(p.id)" @click="saved.has(p.id) ? saved.delete(p.id) : saved.add(p.id)">
            <BIcon name="star" :filled="saved.has(p.id)" />
          </BPressButton>
        </div>

        <div class="body">
          <p v-if="liked.has(p.id)" class="likes">{{ t('feed.post.likedByMe') }}</p>
          <BClampText v-if="photoPrompt(p)" class="prompt" :text="photoPrompt(p) ?? ''" />
          <p v-else class="b-meta">{{ t('gallery.shared.noSettings') }}</p>
        </div>
      </article>
    </template>
  </div>
</template>
<style scoped>
.feed{max-width:470px;width:100%;margin:0 auto;display:flex;flex-direction:column}
.circle{display:flex;gap:14px;margin:0;padding:4px 12px 14px;list-style:none;border-bottom:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.member{flex:none;width:68px;display:flex;flex-direction:column;align-items:center;gap:6px}
.ring{width:64px;height:64px;border-radius:50%;padding:3px;box-sizing:border-box;background:conic-gradient(from 200deg,var(--p-amber-400),var(--p-wine-500),var(--tint),var(--p-amber-400))}
.face{width:100%;height:100%;border-radius:50%;box-sizing:border-box;border:3px solid var(--canvas);display:grid;place-items:center;font-weight:700;color:var(--on-tint)}
.mname{max-width:100%;font-size:var(--fs-caption);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.h0{background:linear-gradient(135deg,var(--p-wine-600),var(--p-amber-400))}
.h1{background:linear-gradient(135deg,var(--p-teal-400),var(--p-wine-700))}
.h2{background:linear-gradient(135deg,var(--p-green-500),var(--p-teal-700))}
.h3{background:linear-gradient(135deg,var(--p-amber-700),var(--p-sand-900))}
.post{display:flex;flex-direction:column;padding-bottom:12px;border-bottom:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.head{display:flex;align-items:center;gap:10px;padding:10px 4px 10px 12px;min-width:0}
.ava{flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:var(--fs-caption);font-weight:700;color:var(--on-tint);box-shadow:0 0 0 2px var(--canvas),0 0 0 4px var(--tint)}
.who{flex:1;min-width:0;display:flex;align-items:baseline;gap:6px}
.name{font-weight:650;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{flex:none;padding:0 7px;border-radius:var(--r-pill);background:var(--tint);color:var(--on-tint);font-size:var(--fs-footnote);font-weight:700}
.pic{position:relative;aspect-ratio:4/5;background:var(--media-bg);display:grid;place-items:center;user-select:none;overflow:hidden}
.pic img{width:100%;height:100%;object-fit:cover;display:block}
.burst{position:absolute;inset:0;display:grid;place-items:center;color:var(--on-tint);pointer-events:none;filter:drop-shadow(0 6px 16px var(--scrim));animation:pop var(--dur-stage) var(--spring) forwards}
.acts{display:flex;align-items:center;padding:4px 6px 0}
.grow{flex:1}
.on{color:var(--danger)}
.kept{color:var(--tint-ink)}
.body{display:flex;flex-direction:column;gap:4px;padding:0 12px}
.body p{margin:0}
.likes{font-weight:700}
.prompt{margin:0}
@keyframes pop{0%{transform:scale(0);opacity:0}15%{transform:scale(1.15);opacity:1}30%{transform:scale(.95)}45%,75%{transform:scale(1);opacity:1}100%{transform:scale(1) translateY(-16px);opacity:0}}
@media (prefers-reduced-motion:reduce){.burst{animation-duration:1ms}}
</style>
