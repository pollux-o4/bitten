<script setup lang="ts">
import { computed } from 'vue';
import BChip from '../control/BChip.vue';
import BFileButton from '../control/BFileButton.vue';
import BPressButton from '../control/BPressButton.vue';
import BToggle from '../control/BToggle.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BAttachmentStrip from './BAttachmentStrip.vue';
import type { AttachItem, ChannelItem } from './post';

/**
 * Structure: 게시물 쓰기(SHARE-013 1~4·13). 본문 + 첨부 여러 개(빼기·순서) + 채널 0~1개 + 민감·동의.
 * 파일 판정(종류별 크기·개수 상한)은 부모가 계약으로 하고, 막힌 것은 notice로 받아 보내기 전에 보여 준다.
 */
const props = defineProps<{
  channels: readonly ChannelItem[];
  textMax: number;
  attachMax: number;
  busy?: boolean;
  /** 사전 차단 안내(상한 넘은 파일 등). */
  notice?: string | undefined;
}>();
const body = defineModel<string>('body', { default: '' });
const attachments = defineModel<AttachItem[]>('attachments', { default: () => [] });
const channel = defineModel<string | undefined>('channel', { default: undefined });
const sensitive = defineModel<boolean>('sensitive', { default: false });
const agreed = defineModel<boolean>('agreed', { default: false });
const emit = defineEmits<{ add: [files: File[]]; publish: [] }>();
const length = computed(() => [...body.value.trim()].length);
const tooLong = computed(() => length.value > props.textMax);
const full = computed(() => attachments.value.length >= props.attachMax);
const empty = computed(() => length.value === 0 && attachments.value.length === 0);
const ready = computed(() => !empty.value && !tooLong.value && agreed.value && !props.busy);
</script>
<template>
  <form class="compose" @submit.prevent="ready && emit('publish')">
    <div class="field">
      <textarea v-model="body" rows="4" :aria-label="t('feed.compose.body')" :placeholder="t('feed.compose.placeholder')" :aria-invalid="tooLong || undefined" />
      <span class="count" :class="{ over: tooLong }">{{ t('feed.compose.count', { n: length, max: textMax }) }}</span>
    </div>
    <BAttachmentStrip v-if="attachments.length" v-model="attachments" />
    <div class="row">
      <div class="adds">
        <BFileButton accept="" multiple variant="secondary" :label="t('feed.compose.add')" :busy="full" @pick="emit('add', $event)">
          <BIcon name="plus" :size="18" />{{ t('feed.compose.add') }}
        </BFileButton>
        <!-- 다른 출처(내 그림 등): 같은 줄의 두 번째 첨부 입구 -->
        <slot name="sources" />
      </div>
      <span class="b-meta tally">{{ t('feed.compose.attachCount', { n: attachments.length, max: attachMax }) }}</span>
    </div>
    <p v-if="full" class="note">{{ t('feed.compose.full', { max: attachMax }) }}</p>
    <p v-if="notice" class="note warn" role="status"><BIcon name="alert" :size="16" />{{ notice }}</p>
    <fieldset v-if="channels.length" class="chans">
      <legend class="b-meta">{{ t('feed.compose.channel') }}</legend>
      <div class="scroll b-scroll-x">
        <BChip :pressed="channel === undefined" @toggle="channel = undefined">{{ t('feed.channel.none') }}</BChip>
        <BChip v-for="c in channels" :key="c.id" class="c" :pressed="channel === c.id" :title="c.name" @toggle="channel = c.id">#{{ c.name }}</BChip>
      </div>
    </fieldset>
    <div class="opt"><span>{{ t('gallery.shared.sensitive') }}</span><BToggle v-model="sensitive" :label="t('gallery.shared.sensitive')" /></div>
    <label class="opt agree"><input v-model="agreed" type="checkbox" /><span>{{ t('gallery.shared.agree') }}</span></label>
    <BPressButton variant="primary" class="send" :disabled="!ready" :loading="busy" @click="emit('publish')">{{ t('feed.post.compose') }}</BPressButton>
  </form>
</template>
<style scoped>
.compose{display:flex;flex-direction:column;gap:12px;min-width:0}
.field{position:relative;display:block}
textarea{width:100%;box-sizing:border-box;resize:vertical;min-height:112px;padding:12px 12px 28px;border-radius:var(--r-control);border:1px solid var(--control-edge);background:var(--field);color:var(--ink);font:inherit;font-size:var(--fs-body);line-height:1.5}
.count{position:absolute;right:12px;bottom:8px;font-size:var(--fs-footnote);color:var(--ink-muted);font-variant-numeric:tabular-nums}
.count.over{color:var(--danger);font-weight:600}
.row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
.adds{display:flex;flex-wrap:wrap;gap:8px;min-width:0}
.tally{font-variant-numeric:tabular-nums;white-space:nowrap}
.note{margin:0;display:flex;align-items:center;gap:6px;font-size:var(--fs-footnote);color:var(--ink-muted)}
.note.warn{color:var(--warning)}
.chans{border:0;margin:0;padding:0;min-width:0;display:grid;gap:6px}
.scroll{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:2px}
.scroll > *{flex:none}
.c{max-width:14em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:inline-block;line-height:calc(var(--touch) - 12px)}
.opt{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:var(--touch);font-size:var(--fs-body)}
.agree{justify-content:flex-start;font-size:var(--fs-footnote)}
.agree input{width:20px;height:20px;flex:none;accent-color:var(--tint)}
.send{width:100%;position:sticky;bottom:0;z-index:1;box-shadow:0 -12px 16px var(--canvas)}
</style>
