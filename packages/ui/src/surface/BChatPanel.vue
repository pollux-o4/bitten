<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BChatReply from '../structure/BChatReply.vue';
import type { GrubMood } from '../structure/BGrub.vue';
import { chatMood } from '../structure/grub/mood';

export interface ChatTurn {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  error?: string;
  /** 사용자 말에 붙인 사진(미리보기 주소). */
  images?: readonly string[];
}

/**
 * Surface 안 채팅 한 화면(표시 전용): 머리 · 대화 · 입력. 상태는 부르는 쪽이 갖고, 여기서는 그리고 알리기만 한다.
 * 첫 화면 = 번지는 빛 + 인사 + 시작 문장 · 사용자 말 = 강조색 말풍선 · 답 = 바탕 위 잉크 글.
 */
const props = defineProps<{
  title: string;
  subtitle?: string;
  turns: readonly ChatTurn[];
  streaming?: boolean;
  starters?: readonly string[];
  /** 보낼 사진 미리보기. 있으면 글 없이도 보낼 수 있다. */
  attachments?: readonly string[];
  /** 사진 붙이기 칸을 보일지(최대치면 막는다). */
  attachable?: boolean;
  /** 입력 줄 위 안내(장수 초과 등). */
  notice?: string;
}>();
const emit = defineEmits<{
  send: [text: string];
  stop: [];
  reset: [];
  close: [];
  retry: [];
  use: [text: string];
  attach: [files: File[]];
  detach: [index: number];
}>();
const ACCEPT = ['image/png', 'image/jpeg', 'image/webp'];
const picker = ref<HTMLInputElement>();
const images = (list: Iterable<File> | ArrayLike<File> | null | undefined) =>
  Array.from(list ?? []).filter((f) => ACCEPT.includes(f.type));
function attach(list: Iterable<File> | ArrayLike<File> | null | undefined) {
  const files = images(list);
  if (files.length) emit('attach', files);
}
function picked() {
  attach(picker.value?.files);
  if (picker.value) picker.value.value = ''; // 같은 파일을 다시 골라도 change가 오게
}
/** 붙여넣기에 사진이 있으면 사진으로 받는다(글은 그대로 붙는다). */
const onPaste = (e: ClipboardEvent) => attach(Array.from(e.clipboardData?.files ?? []));
const canSend = computed(() => Boolean(draft.value.trim() || props.attachments?.length));

const draft = ref('');
const input = ref<HTMLTextAreaElement>();
const scroller = ref<HTMLElement>();
const last = computed(() => props.turns[props.turns.length - 1]);
const pending = (turn: ChatTurn) => Boolean(props.streaming) && turn === last.value && !turn.content;
/** 캐릭터 슬롯(avatar)에 넘기는 표정(ASSIST-001 · chatMood). */
const asked = computed(() => props.turns.findLast((t) => t.role === 'user'));
const mood = computed<GrubMood>(() =>
  chatMood({
    streaming: Boolean(props.streaming),
    asked: asked.value,
    answer: last.value?.role === 'assistant' ? last.value : undefined,
  }),
);
defineSlots<{ avatar?: (p: { mood: GrubMood; size: number }) => unknown }>();

function grow() {
  const el = input.value;
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
}
function send(text = draft.value) {
  if ((!text.trim() && !props.attachments?.length) || props.streaming) return;
  draft.value = '';
  void nextTick(grow);
  emit('send', text);
}
function onKey(e: KeyboardEvent) {
  // 한글 조합 중 Enter는 글자 확정이다
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send();
  }
}

/** 바닥에 붙어 있을 때만 따라 내려간다: 위로 올려 읽는 중이면 끌어내리지 않는다. */
const pinned = ref(true);
const onScroll = () => {
  const el = scroller.value;
  if (el) pinned.value = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
};
watch(
  () => [props.turns.length, last.value?.content, last.value?.thinking],
  async ([n], [o]) => {
    if ((n as number) > (o as number)) pinned.value = true;
    if (!pinned.value) return;
    await nextTick();
    scroller.value?.scrollTo({ top: scroller.value.scrollHeight });
  },
);
</script>
<template>
  <div class="chat">
    <header class="top">
      <slot name="avatar" :mood="mood" :size="34"><span class="mark" aria-hidden="true"><BIcon name="sparkles" :size="18" /></span></slot>
      <div class="who">
        <h2>{{ title }}</h2>
        <p v-if="subtitle">{{ subtitle }}</p>
      </div>
      <button v-if="turns.length" type="button" class="icon" :aria-label="t('assist.panel.new')" :data-tip="t('assist.panel.new')" @click="emit('reset')"><BIcon name="edit" :size="20" /></button>
      <button type="button" class="icon" :aria-label="t('assist.panel.close')" @click="emit('close')"><BIcon name="close" :size="20" /></button>
    </header>

    <div ref="scroller" class="feed" @scroll.passive="onScroll">
      <div v-if="!turns.length" class="hello">
        <div class="art"><slot name="avatar" mood="idle" :size="76"><div class="orb" aria-hidden="true" /></slot></div>
        <h3>{{ t('assist.hello.title') }}</h3>
        <p>{{ t('assist.hello.note') }}</p>
        <ul v-if="starters?.length" class="starters">
          <li v-for="(s, i) in starters" :key="s" :style="{ '--i': i }"><button type="button" @click="send(s)"><span>{{ s }}</span><BIcon name="chevron" :size="16" /></button></li>
        </ul>
      </div>
      <TransitionGroup v-else name="turn" tag="ol" class="turns" aria-live="polite">
        <li v-for="turn in turns" :key="turn.id" :class="turn.role">
          <template v-if="turn.role === 'user'">
            <div v-if="turn.images?.length" class="shots"><img v-for="src in turn.images" :key="src" :src="src" alt="" /></div>
            <p v-if="turn.content" class="bubble">{{ turn.content }}</p>
          </template>
          <template v-else>
            <details v-if="turn.thinking" class="thought">
              <summary><span class="dot" :class="{ on: pending(turn) }" />{{ pending(turn) ? t('assist.thought.live') : t('assist.thought.label') }}<BIcon name="chevron" :size="14" /></summary>
              <p>{{ turn.thinking }}</p>
            </details>
            <div v-else-if="pending(turn)" class="wait" role="status" :aria-label="t('assist.thought.live')"><slot name="avatar" mood="think" :size="28" /><i /><i /><i /></div>
            <BChatReply v-if="turn.content" :text="turn.content" :live="streaming && turn === last" @use="(p) => emit('use', p)" />
            <p v-if="turn.error" class="err" role="alert">
              <BIcon name="alert" :size="16" /><span>{{ turn.error }}</span>
              <button v-if="turn === last" type="button" @click="emit('retry')">{{ t('assist.action.retry') }}</button>
            </p>
          </template>
        </li>
      </TransitionGroup>
    </div>

    <form class="compose" @submit.prevent="send()" @dragover.prevent @drop.prevent="attach(Array.from($event.dataTransfer?.files ?? []))">
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
      <TransitionGroup v-if="attachments?.length" name="chip" tag="ul" class="tray">
        <li v-for="(src, i) in attachments" :key="src">
          <img :src="src" alt="" />
          <button type="button" class="x" :aria-label="t('assist.image.remove')" @click="emit('detach', i)"><BIcon name="close" :size="14" /></button>
        </li>
      </TransitionGroup>
      <div class="field">
        <template v-if="attachable !== undefined">
          <button type="button" class="clip" :disabled="!attachable" :aria-label="t('assist.image.attach')" :data-tip="t('assist.image.attach')" @click="picker?.click()"><BIcon name="photos" :size="20" /></button>
          <input ref="picker" type="file" :accept="ACCEPT.join(',')" multiple hidden @change="picked" />
        </template>
        <textarea ref="input" v-model="draft" data-autofocus rows="1" :aria-label="t('assist.input.label')" :placeholder="t('assist.input.placeholder')" enterkeyhint="send" @input="grow" @keydown="onKey" @paste="onPaste" />
        <Transition name="swap" mode="out-in">
          <button v-if="streaming" key="stop" type="button" class="go stop" :aria-label="t('assist.action.stop')" @click="emit('stop')"><span class="sq" /></button>
          <button v-else key="send" type="submit" class="go" :disabled="!canSend" :aria-label="t('assist.action.send')"><BIcon name="arrowUp" :size="20" /></button>
        </Transition>
      </div>
      <p class="fine">{{ t('assist.panel.disclaimer') }}</p>
    </form>
  </div>
</template>
<style scoped>
.chat{--gutter:16px;flex:1;min-height:0;display:flex;flex-direction:column}
.top{flex:none;display:flex;align-items:center;gap:10px;padding:12px 8px 8px var(--gutter)}
.mark{width:34px;height:34px;border-radius:var(--r-control);display:grid;place-items:center;color:var(--on-tint);
  background:linear-gradient(145deg,color-mix(in srgb,var(--tint) 70%,var(--on-tint)),var(--tint));box-shadow:0 4px 14px color-mix(in srgb,var(--tint) 35%,transparent)}
.who{flex:1;min-width:0}
.who h2{margin:0;font-size:var(--fs-headline);font-weight:700;letter-spacing:var(--track-tight);line-height:1.2}
.who p{margin:1px 0 0;font-size:var(--fs-caption);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.icon{width:var(--touch);height:var(--touch);display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--ink-muted);cursor:pointer;transition:background-color var(--dur-fast) ease,color var(--dur-fast) ease,transform var(--dur-fast) var(--ease-out)}
.icon:active{transform:scale(.94)}
@media (hover:hover) and (pointer:fine){.icon:hover{background:color-mix(in srgb,var(--ink) 7%,transparent);color:var(--ink)}}
.icon:focus-visible,.go:focus-visible,.starters button:focus-visible,.err button:focus-visible,.thought summary:focus-visible{outline:2px solid var(--tint);outline-offset:2px}

.feed{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:4px var(--gutter) 12px;scrollbar-width:thin;
  mask-image:linear-gradient(transparent,var(--ink) 14px,var(--ink) calc(100% - 14px),transparent)}

.hello{min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-end;padding:24px 0 4px}
.art{margin-bottom:18px;animation:float 6s ease-in-out infinite}
.orb{position:relative;width:56px;height:56px;border-radius:50%;
  background:radial-gradient(circle at 30% 26%,color-mix(in srgb,var(--on-tint) 85%,var(--tint)) 0,color-mix(in srgb,var(--tint) 55%,var(--on-tint)) 34%,var(--tint) 72%);
  box-shadow:0 10px 30px color-mix(in srgb,var(--tint) 38%,transparent),inset 0 -4px 10px color-mix(in srgb,var(--tint) 70%,var(--ink))}
/* 번지는 빛(DESIGN.md §0): 공 뒤로 흐린 빛 한 겹. */
.orb::before{content:"";position:absolute;inset:-60%;z-index:-1;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--tint) 28%,transparent),transparent 65%);filter:blur(8px)}
@keyframes float{50%{transform:translateY(-5px) scale(1.03)}}
.hello h3{margin:0;font-size:var(--fs-title);font-weight:800;letter-spacing:var(--track-display);line-height:1.15}
.hello > p{margin:6px 0 20px;color:var(--ink-muted);font-size:var(--fs-footnote)}
.starters{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.starters li{animation:rise var(--dur-slow) var(--ease-out) both;animation-delay:calc(var(--i) * var(--stagger) * 3 + 120ms)}
.starters button{width:100%;min-height:48px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px 10px 16px;text-align:left;
  border:1px solid color-mix(in srgb,var(--ink) 9%,transparent);border-radius:var(--r-control);background:color-mix(in srgb,var(--tile) 60%,transparent);color:var(--ink);font:inherit;font-size:var(--fs-footnote);cursor:pointer;
  transition:transform var(--dur-fast) var(--ease-out),background-color var(--dur-fast) ease,border-color var(--dur-fast) ease}
@media (hover:hover) and (pointer:fine){.starters button:hover{background:var(--tile);border-color:color-mix(in srgb,var(--tint) 35%,transparent)}}
.starters button:active{transform:scale(.98)}
.starters .b-icon{color:var(--ink-muted);transition:transform var(--dur-fast) var(--ease-out)}
@media (hover:hover) and (pointer:fine){.starters button:hover .b-icon{transform:translateX(2px);color:var(--tint-ink)}}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}

.turns{list-style:none;margin:0;padding:8px 0 0;display:flex;flex-direction:column;gap:18px}
.turns .user{display:flex;justify-content:flex-end}
.bubble{margin:0;max-width:82%;padding:10px 15px;border-radius:var(--r-tile) var(--r-tile) var(--r-photo) var(--r-tile);background:var(--tint);color:var(--on-tint);
  font-size:var(--fs-body);line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 2px 10px color-mix(in srgb,var(--tint) 22%,transparent)}
.turn-enter-active{transition:opacity var(--dur-base) var(--ease-out),transform var(--dur-base) var(--ease-out)}
.turn-enter-from{opacity:0;transform:translateY(10px)}
.user.turn-enter-from{transform:translateY(10px) scale(.96);transform-origin:right bottom}

.thought{margin:0 0 8px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.thought summary{display:inline-flex;align-items:center;gap:7px;min-height:32px;cursor:pointer;list-style:none;font-weight:600;border-radius:var(--r-photo)}
.thought summary::-webkit-details-marker{display:none}
.thought summary .b-icon{transition:transform var(--dur-fast) var(--ease-out)}
.thought[open] summary .b-icon{transform:rotate(90deg)}
.thought p{margin:4px 0 0;padding-left:12px;border-left:2px solid color-mix(in srgb,var(--ink) 12%,transparent);white-space:pre-wrap;line-height:1.55;max-height:180px;overflow-y:auto}
.dot{width:7px;height:7px;border-radius:50%;background:var(--ink-muted);opacity:.6}
.dot.on{background:var(--tint);opacity:1;animation:pulse var(--dur-loop) ease-in-out infinite}
@keyframes pulse{50%{transform:scale(.6);opacity:.4}}
.wait{display:flex;align-items:center;gap:5px;padding:6px 0}
.wait .b-grub{margin-right:4px}
.wait i{width:7px;height:7px;border-radius:50%;background:var(--ink-muted);animation:bob 1.1s ease-in-out infinite}
.wait i:nth-of-type(2){animation-delay:.14s}
.wait i:nth-of-type(3){animation-delay:.28s}
@keyframes bob{0%,60%,100%{transform:none;opacity:.35}30%{transform:translateY(-4px);opacity:1}}
.err{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0 0;color:var(--danger);font-size:var(--fs-footnote)}
.err button{min-height:var(--touch);padding:0 12px;border:0;border-radius:var(--r-pill);background:color-mix(in srgb,var(--danger) 12%,transparent);color:var(--danger);font:inherit;font-weight:600;cursor:pointer}

.compose{flex:none;padding:8px var(--gutter) 12px}
.field{display:flex;align-items:flex-end;gap:6px;padding:4px 4px 4px 16px;border-radius:var(--r-tile);background:color-mix(in srgb,var(--ink) 5%,transparent);border:1px solid color-mix(in srgb,var(--ink) 10%,transparent);transition:border-color var(--dur-fast) ease,background-color var(--dur-fast) ease}
/* 시트 위 = 잉크(DESIGN.md §2): 그림자 대신 선 한 줄과 한 톤 바탕, 포커스는 강조색 선. */
.field:focus-within{border-color:color-mix(in srgb,var(--tint) 60%,transparent);background:color-mix(in srgb,var(--ink) 3%,transparent)}
/* 사진 붙이기는 왼쪽 끝 둥근 칸: 있으면 글 시작을 칸 너비만큼 민다. */
.field:has(.clip){padding-left:4px}
.clip{flex:none;width:var(--touch);height:var(--touch);border:0;border-radius:50%;display:grid;place-items:center;background:none;color:var(--ink-muted);cursor:pointer;transition:color var(--dur-fast) ease,background-color var(--dur-fast) ease}
@media (hover:hover) and (pointer:fine){.clip:hover:not(:disabled){color:var(--ink);background:color-mix(in srgb,var(--ink) 7%,transparent)}}
.clip:disabled{opacity:.35;cursor:default}
.clip:focus-visible,.x:focus-visible{outline:2px solid var(--tint);outline-offset:2px}
.tray{list-style:none;margin:0 0 8px;padding:0 2px;display:flex;gap:8px;flex-wrap:wrap}
.tray li{position:relative;width:64px;height:64px}
.tray img{width:100%;height:100%;object-fit:cover;border-radius:var(--r-control);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 10%,transparent)}
/* 빼기: 눈에 보이는 점은 작게, 누르는 자리는 44px(DESIGN.md 터치). */
.x{position:absolute;top:-14px;right:-14px;width:var(--touch);height:var(--touch);border:0;padding:0;background:none;display:grid;place-items:center;cursor:pointer;color:var(--canvas)}
.x::before{content:"";position:absolute;width:22px;height:22px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 2px var(--canvas)}
.x .b-icon{position:relative}
.chip-enter-active,.chip-leave-active{transition:transform var(--dur-fast) var(--ease-out),opacity var(--dur-fast) ease}
.chip-enter-from,.chip-leave-to{transform:scale(.85);opacity:0}
.notice{margin:0 0 6px;padding:0 4px;font-size:var(--fs-caption);color:var(--ink-muted)}
.shots{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;max-width:82%;margin-left:auto}
.shots img{width:120px;height:120px;object-fit:cover;border-radius:var(--r-tile);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 8%,transparent)}
.turns .user{flex-direction:column;align-items:flex-end;gap:6px}
textarea{flex:1;box-sizing:border-box;min-height:var(--touch);max-height:160px;padding:12px 0;border:0;outline:0;resize:none;background:none;color:var(--ink);font:inherit;font-size:var(--fs-body);line-height:1.4}
textarea::placeholder{color:var(--ink-muted)}
.go{flex:none;width:var(--touch);height:var(--touch);border:0;border-radius:50%;display:grid;place-items:center;background:var(--tint);color:var(--on-tint);cursor:pointer;
  transition:transform var(--dur-fast) var(--ease-out),background-color var(--dur-fast) ease,color var(--dur-fast) ease}
.go:active:not(:disabled){transform:scale(.94)}
.go:disabled{background:transparent;color:var(--ink-muted);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink-muted) 45%,transparent);cursor:default}
.go.stop{background:var(--ink);color:var(--canvas)}
.sq{width:12px;height:12px;border-radius:var(--r-photo);background:currentColor}
.swap-enter-active,.swap-leave-active{transition:transform var(--dur-fast) var(--ease-out),opacity var(--dur-fast) var(--ease-out),filter var(--dur-fast) var(--ease-out)}
.swap-enter-from,.swap-leave-to{transform:scale(.8);opacity:0;filter:blur(2px)}
.fine{margin:7px 0 0;text-align:center;font-size:var(--fs-caption);color:var(--ink-muted)}
@media (prefers-reduced-motion:reduce){.art,.starters li,.dot.on,.wait i{animation:none}}
</style>
