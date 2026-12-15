<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import BComposer from './BComposer.vue';

/**
 * 1:1 대화(SHARE-011): 말풍선(내 글 오른쪽) + 아래 보내기. 새 글이 오면 맨 아래로.
 * 머리(상대 아바타·이름)는 #head, 안내 한 줄은 #note 자리에 부르는 쪽이 둔다.
 */
const props = defineProps<{
  messages: readonly { id: string; text: string; when: string; mine: boolean; sealed?: boolean }[];
  label: string;
  send: string;
  max: number;
  busy?: boolean;
}>();
const emit = defineEmits<{ send: [text: string] }>();
const list = ref<HTMLElement>();
watch(
  () => props.messages.length,
  async () => {
    await nextTick();
    list.value?.scrollTo({ top: list.value.scrollHeight });
  },
  { immediate: true },
);
</script>
<template>
  <section class="chat">
    <header class="head"><slot name="head" /></header>
    <ol ref="list" class="talk b-scroll-y">
      <li class="note b-meta"><slot name="note" /></li>
      <li v-for="m in messages" :key="m.id" class="m" :class="{ mine: m.mine, sealed: m.sealed }">
        <p class="bubble">{{ m.text }}</p>
        <span class="when">{{ m.when }}</span>
      </li>
    </ol>
    <BComposer class="foot" :label="label" :send="send" :max="max" :busy="!!busy" @send="emit('send', $event)" />
  </section>
</template>
<style scoped>
.chat{display:flex;flex-direction:column;height:100%;min-height:0}
.head{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--tile-edge)}
.talk{flex:1;min-height:0;margin:0;padding:12px;list-style:none;display:flex;flex-direction:column;gap:6px}
.note{text-align:center;padding:8px 16px 16px}
.m{display:flex;flex-direction:column;align-items:flex-start;max-width:78%}
.m.mine{align-self:flex-end;align-items:flex-end}
.bubble{margin:0;padding:8px 12px;border-radius:var(--r-sheet);background:var(--tile);font-size:var(--fs-body);line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}
.mine .bubble{background:var(--tint);color:var(--on-tint)}
.sealed .bubble{background:transparent;color:var(--ink-muted);font-style:italic;box-shadow:inset 0 0 0 1px var(--tile-edge)}
.when{padding:2px 6px 0;color:var(--ink-muted);font-size:var(--fs-footnote)}
.foot{padding:8px 12px;border-top:1px solid var(--tile-edge)}
</style>
