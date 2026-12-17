<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import type { Box } from '../motion/flip';
import BAvatarRing from './BAvatarRing.vue';
import { type StoryAt, type StoryPerson, storyFill, storyHop, storyNext, storyPrev } from './story';
import { useStoryClock } from './story-clock';
import { useStoryGesture } from './story-gesture';
import { storyEnter, storyLeave, trapTab } from './story-motion';

/**
 * Structure: 서클 스토리 보기(SHARE-015). 순서·시계 story.ts · 손짓 story-gesture · 열고 닫기 story-motion.
 * people[].start·fresh는 부르는 쪽이 열 때 한 번 정한다(봄을 내보내도 순서가 흔들리지 않게).
 */
const props = defineProps<{ people: StoryPerson[]; lane: number; origin?: Box | undefined; sent?: boolean }>();
const emit = defineEmits<{
  seen: [person: string, item: string];
  close: [];
  profile: [person: string];
  like: [item: string, on: boolean];
  reply: [item: string, text: string];
}>();

const lanes = computed(() => props.people.map((p) => ({ count: p.items.length, fresh: p.fresh, start: p.start })));
const at = ref<{ lane: number; item: number }>({ lane: props.lane, item: props.people[props.lane]?.start ?? 0 });
const person = computed(() => props.people[at.value.lane]);
const item = computed(() => person.value?.items[at.value.item]);

const root = ref<HTMLElement | null>(null);
const card = ref<HTMLElement | null>(null);
const backdrop = ref<HTMLElement | null>(null);
const video = ref<HTMLVideoElement | null>(null);
const userPaused = ref(false);
const typing = ref(false);
const reply = ref('');
const closing = ref(false);

function go(next: StoryAt | undefined) {
  if (next === null) return close();
  if (next) at.value = next;
}
const toNext = () => go(storyNext(lanes.value, at.value));
const toPrev = () => go(storyPrev(at.value));
const gesture = useStoryGesture({
  card,
  backdrop,
  canHop: (dir) => !!storyHop(lanes.value, at.value, dir),
  hop: (dir) => go(storyHop(lanes.value, at.value, dir)),
  tap: (side) => (side === 'prev' ? toPrev() : toNext()),
  dismiss: () => void close(),
  blocked: () => closing.value,
});
const { held } = gesture;
const { clock, loading, restart } = useStoryClock(
  item,
  video,
  [userPaused, held, typing, gesture.dragging, closing],
  () => toNext(),
);
const togglePause = () => {
  userPaused.value = !userPaused.value;
};

function startItem() {
  const it = item.value;
  restart();
  reply.value = '';
  if (it && person.value) emit('seen', person.value.key, it.key);
  preload();
}
watch(() => `${at.value.lane}:${at.value.item}`, startItem);

const warmed = new Set<string>();
function preload() {
  for (const n of [storyNext(lanes.value, at.value), storyPrev(at.value)]) {
    const it = n ? props.people[n.lane]?.items[n.item] : undefined;
    const src = it?.kind === 'video' ? it.poster : it?.src;
    if (src && !warmed.has(src)) {
      warmed.add(src);
      Object.assign(new Image(), { decoding: 'async', src });
    }
  }
}

const fill = (i: number) => storyFill(i, at.value.item, clock.value);

async function close() {
  if (closing.value) return;
  closing.value = true;
  await storyLeave(card.value, backdrop.value, props.origin);
  emit('close');
}

const KEYS: Record<string, () => void> = {
  ArrowRight: toNext,
  ArrowLeft: toPrev,
  ' ': togglePause,
};
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    void close();
  } else if (e.key === 'Tab') trapTab(root.value, e);
  else if ((e.target as HTMLElement).tagName !== 'INPUT' && KEYS[e.key]) {
    e.preventDefault();
    KEYS[e.key]?.();
  }
}

function sendReply() {
  const text = reply.value.trim();
  if (text && item.value) emit('reply', item.value.key, text);
}
// 칸은 보냄이 확인될 때만 비운다: 실패하면 쓴 글이 남는다.
watch(
  () => props.sent,
  (s) => {
    if (s) reply.value = '';
  },
);
const onMediaReady = () => {
  loading.value = false;
};

let returnFocus: HTMLElement | null = null;
onMounted(async () => {
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  startItem();
  await nextTick();
  if (card.value) storyEnter(card.value, backdrop.value, props.origin);
  root.value?.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  returnFocus?.focus({ preventScroll: true });
});
defineExpose({ close });
</script>
<template>
  <Teleport to="body">
    <div
      ref="root"
      class="story"
      role="dialog"
      aria-modal="true"
      :aria-label="person ? t('feed.story.label', { name: person.name }) : undefined"
      tabindex="-1"
      @keydown="onKey"
    >
      <div ref="backdrop" class="backdrop" aria-hidden="true" @click="close" />
      <div v-if="person && item" ref="card" class="card" :class="{ bare: held }">
        <div
          class="stage"
          @pointerdown="gesture.onDown"
          @pointermove="gesture.onMove"
          @pointerup="gesture.onUp"
          @pointercancel="gesture.onUp"
          @contextmenu.prevent
        >
          <video
            v-if="item.kind === 'video'"
            ref="video"
            :key="item.key"
            class="media"
            :src="item.src"
            :poster="item.poster"
            autoplay
            muted
            playsinline
            :aria-label="item.alt"
            @canplay="onMediaReady"
            @error="onMediaReady"
            @ended="toNext"
          />
          <img
            v-else-if="item.src"
            :key="item.key"
            class="media"
            :src="item.src"
            :alt="item.alt ?? ''"
            draggable="false"
            @load="onMediaReady"
            @error="onMediaReady"
          />
          <p v-else class="text">{{ item.text }}</p>
        </div>
        <header class="top chrome">
          <ol class="bars" :aria-label="t('feed.story.position', { i: at.item + 1, n: person.items.length })">
            <li v-for="(it, i) in person.items" :key="it.key" class="bar">
              <span class="fill" :style="{ transform: `scaleX(${fill(i)})` }" />
            </li>
          </ol>
          <div class="who">
            <button type="button" class="person" :aria-label="t('feed.story.profile')" @click="emit('profile', person.key)">
              <BAvatarRing :name="person.name" :src="person.src" ring="none" size="sm" />
              <span class="name">{{ person.name }}</span>
              <span class="when">{{ item.when }}</span>
            </button>
            <BPressButton variant="media" shape="round" :label="t(userPaused ? 'feed.story.play' : 'feed.story.pause')" @click="togglePause">
              <BIcon :name="userPaused ? 'play' : 'pause'" :size="18" />
            </BPressButton>
            <BPressButton variant="media" shape="round" :label="t('feed.story.more')" @click="emit('profile', person.key)">
              <BIcon name="more" :size="18" />
            </BPressButton>
            <BPressButton variant="media" shape="round" :label="t('viewer.close.label')" @click="close">
              <BIcon name="close" :size="18" />
            </BPressButton>
          </div>
        </header>
        <form class="bottom chrome" @submit.prevent="sendReply">
          <input
            v-model="reply"
            class="reply"
            type="text"
            enterkeyhint="send"
            :placeholder="t('feed.story.reply', { name: person.name })"
            :aria-label="t('feed.story.reply', { name: person.name })"
            @focus="typing = true"
            @blur="typing = false"
          />
          <BPressButton
            variant="media"
            shape="round"
            :label="t('feed.post.like')"
            :aria-pressed="!!item.liked"
            :class="{ liked: item.liked }"
            @click="emit('like', item.key, !item.liked)"
          >
            <BIcon name="heart" :size="20" />
          </BPressButton>
          <BPressButton variant="media" shape="round" :label="t('feed.story.send')" :disabled="!reply.trim()" @click="sendReply">
            <BIcon name="send" :size="20" />
          </BPressButton>
          <span class="sr" role="status">{{ sent ? t('feed.story.sent') : '' }}</span>
        </form>
        <button type="button" class="sr" @click="toPrev">{{ t('feed.story.prev') }}</button>
        <button type="button" class="sr" @click="toNext">{{ t('feed.story.next') }}</button>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.story{position:fixed;inset:0;z-index:60;display:grid;place-items:center;outline:none;color:#fff}
.backdrop{position:absolute;inset:0;background:rgba(10,9,8,.92)}
.card{position:relative;width:100%;height:100%;overflow:hidden;background:var(--media-bg);transform-origin:center;will-change:transform;touch-action:none;user-select:none;-webkit-user-select:none}
.stage{position:absolute;inset:0;display:grid;place-items:center;-webkit-touch-callout:none}
.media{max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain;pointer-events:none}
.text{max-width:80%;margin:0;font-size:var(--fs-title, 22px);line-height:1.4;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere}
.chrome{position:absolute;left:0;right:0;transition:opacity var(--dur-fade) var(--ease-out)}
.bare .chrome{opacity:0;pointer-events:none}
.top{top:0;padding:calc(env(safe-area-inset-top) + 8px) 8px 24px;background:linear-gradient(rgba(0,0,0,.45),transparent)}
.bars{display:flex;gap:3px;margin:0 4px 4px;padding:0;list-style:none}
.bar{flex:1;height:2px;border-radius:var(--r-pill);background:rgba(255,255,255,.35);overflow:hidden}
.fill{display:block;height:100%;background:#fff;transform-origin:left center}
.who{display:flex;align-items:center;gap:0}
.chrome :deep(.pb.round){width:44px;height:44px;min-height:0}
.person{flex:1;min-width:0;min-height:44px;display:flex;align-items:center;gap:8px;padding:0 4px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.name{font-weight:600;font-size:var(--fs-body);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.when{flex:none;font-size:var(--fs-caption);opacity:.75}
.bottom{bottom:0;display:flex;align-items:center;gap:2px;padding:24px 8px calc(env(safe-area-inset-bottom) + 10px);background:linear-gradient(transparent,rgba(0,0,0,.45))}
.reply{flex:1;min-width:0;height:44px;padding:0 16px;border-radius:var(--r-pill);border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;font:inherit;font-size:var(--fs-body)}
@media (pointer:coarse){.reply{font-size:var(--fs-title)}}
.reply::placeholder{color:rgba(255,255,255,.8)}
.reply:focus-visible{outline:2px solid #fff;outline-offset:1px}
.liked :deep(svg){color:var(--danger);fill:currentColor}
.sr{position:absolute;width:1px;height:1px;min-width:0;min-height:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0;padding:0}
.sr:focus-visible{position:absolute;top:50%;left:8px;width:auto;height:auto;clip-path:none;padding:8px 12px;border-radius:var(--r-pill);background:rgba(0,0,0,.6);color:#fff}
.sr:last-of-type:focus-visible{left:auto;right:8px}
@media (min-width:768px){
  .card{width:auto;height:min(92dvh,900px);aspect-ratio:9/16;border-radius:var(--r-sheet)}
}
</style>
