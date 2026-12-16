<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import BComposer from '../control/BComposer.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';

/**
 * 1:1 대화(SHARE-011). 메신저 관례:
 * - 내 글 오른쪽·상대 왼쪽. 같은 사람이 같은 분에 잇달아 쓴 글은 붙여 묶고, 시각은 묶음 끝에만.
 * - 날이 바뀌면 가운데 날짜 줄(day). 보내는 중은 흐리게, 실패는 빨간 표시와 「다시 보내기·지우기」.
 * - 맨 아래에 있을 때만 새 글을 따라 내려간다(위 글을 읽는 중이면 그대로, 내가 보낸 글은 항상 따라감).
 * 머리(상대 아바타·이름)는 #head, 안내 한 줄은 #note 자리에 부르는 쪽이 둔다.
 */
type Line = {
  id: string;
  text: string;
  when: string;
  mine: boolean;
  sealed?: boolean;
  day?: string;
  state?: 'sending' | 'failed';
};
const props = defineProps<{
  messages: readonly Line[];
  label: string;
  send: string;
  max: number;
  busy?: boolean;
}>();
const emit = defineEmits<{ send: [text: string]; retry: [id: string]; discard: [id: string] }>();
const rows = computed(() =>
  props.messages.map((m, i, all) => {
    const prev = all[i - 1];
    const next = all[i + 1];
    const dayBreak = !!m.day && m.day !== prev?.day;
    // 같은 사람·같은 분(when)에 잇단 글만 묶는다: 시간이 벌어지면 새 묶음과 시각.
    const joins = (a?: Line, b?: Line) =>
      !!a && !!b && a.mine === b.mine && a.when === b.when && (a.day ?? '') === (b.day ?? '') && !a.state && !b.state;
    const joinsNext = joins(m, next);
    const joinsPrev = !dayBreak && joins(prev, m);
    return { ...m, dayBreak, tail: !joinsNext, head: !joinsPrev };
  }),
);
const list = ref<HTMLElement>();
const atBottom = ref(true);
const onScroll = () => {
  const el = list.value;
  if (el) atBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
};
watch(
  () => props.messages.length,
  async (n, before) => {
    const mineLast = props.messages.at(-1)?.mine;
    if (before !== undefined && !atBottom.value && !mineLast) return;
    await nextTick();
    list.value?.scrollTo({ top: list.value.scrollHeight, behavior: before ? 'smooth' : 'instant' });
  },
  { immediate: true },
);
</script>
<template>
  <section class="chat">
    <header class="head"><slot name="head" /></header>
    <ol ref="list" class="talk b-scroll-y" aria-live="polite" @scroll.passive="onScroll">
      <li class="note b-meta"><slot name="note" /></li>
      <template v-for="m in rows" :key="m.id">
        <li v-if="m.dayBreak" class="day" role="separator">{{ m.day }}</li>
        <li class="m" :class="{ mine: m.mine, sealed: m.sealed, first: m.head, last: m.tail, [m.state ?? 'sent']: true }">
          <p class="bubble">{{ m.text }}</p>
          <span v-if="m.state === 'failed'" class="fail">
            <BIcon name="alert" :size="14" />{{ t('dm.chat.failed') }}
            <button type="button" class="act" @click="emit('retry', m.id)">{{ t('dm.chat.retry') }}</button>
            <button type="button" class="act" @click="emit('discard', m.id)">{{ t('dm.chat.discard') }}</button>
          </span>
          <span v-else-if="m.state === 'sending'" class="when">{{ t('dm.chat.sending') }}</span>
          <span v-else-if="m.tail" class="when">{{ m.when }}</span>
        </li>
      </template>
    </ol>
    <BComposer class="foot" round :label="label" :send="send" :max="max" :busy="!!busy" @send="emit('send', $event)" />
  </section>
</template>
<style scoped>
.chat{display:flex;flex-direction:column;height:100%;min-height:0}
.head{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--tile-edge)}
.talk{flex:1;min-height:0;margin:0;padding:12px;list-style:none;display:flex;flex-direction:column;gap:2px;overscroll-behavior:contain}
.note{text-align:center;padding:8px 16px 16px}
.day{align-self:center;margin:14px 0 8px;color:var(--ink-muted);font-size:var(--fs-footnote);font-weight:600}
.m{display:flex;flex-direction:column;align-items:flex-start;max-width:78%}
.m.first{margin-top:8px}
.m.mine{align-self:flex-end;align-items:flex-end}
/* 묶음 안쪽 모서리는 좁게, 끝 말풍선만 꼬리 쪽 모서리를 좁혀 누가 쓴 묶음인지 보인다. */
.bubble{--r:var(--r-sheet);margin:0;padding:8px 12px;border-radius:var(--r);background:var(--tile);font-size:var(--fs-body);line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}
.m:not(.mine):not(.first) .bubble{border-top-left-radius:6px}
.m:not(.mine):not(.last) .bubble{border-bottom-left-radius:6px}
.mine:not(.first) .bubble{border-top-right-radius:6px}
.mine:not(.last) .bubble{border-bottom-right-radius:6px}
.mine .bubble{background:var(--tint);color:var(--on-tint)}
.sending .bubble{opacity:.6}
.failed .bubble{box-shadow:inset 0 0 0 1.5px var(--danger)}
.sealed .bubble{background:transparent;color:var(--ink-muted);font-style:italic;box-shadow:inset 0 0 0 1px var(--tile-edge)}
.when{padding:2px 6px 0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.fail{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:0 4px;padding:2px 2px 0;color:var(--danger);font-size:var(--fs-footnote)}
.act{white-space:nowrap;min-height:var(--touch);padding:0 6px;border:0;background:none;color:var(--tint-ink);font:inherit;font-weight:650;cursor:pointer}
.foot{padding:8px 12px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--tile-edge)}
@media (prefers-reduced-motion:reduce){.talk{scroll-behavior:auto}}
</style>
