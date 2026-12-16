<script setup lang="ts">
import { computed, ref } from 'vue';
import BPressButton from '../control/BPressButton.vue';
import { t } from '../copy';
import BIcon from '../icons/BIcon.vue';
import BConfirm from '../surface/BConfirm.vue';
import { type ChannelItem, channelQuota, moved } from './post';

/**
 * Structure: 채널 관리(SHARE-013 8~11). 위에서 아래로: 만들기 한 줄 → 목록.
 * 평소 목록은 이름만(고칠 수 있는 줄은 눌러 그 자리에서 고치기·지우기), 방장의 순서 바꾸기는 따로 켜는 모드.
 * remaining: 더 만들 수 있는 개수(null = 방장, 제한 없음). 0이면 만들기 칸 대신 한도 안내. 지우기는 확인을 거친다.
 */
const props = defineProps<{
  channels: readonly ChannelItem[];
  remaining: number | null;
  /** 구성원 한도(안내 문구용). */
  limit: number;
  nameMax: number;
  aboutMax: number;
  /** 방장: 순서 바꾸기. */
  reorder?: boolean;
  busy?: boolean;
  error?: string | undefined;
}>();
const emit = defineEmits<{
  create: [dto: { name: string; about?: string }];
  update: [id: string, dto: { name: string; about?: string }];
  remove: [id: string];
  reorder: [ids: string[]];
}>();
const editing = ref<string>();
const ordering = ref(false);
const canOrder = computed(() => props.reorder && props.channels.length > 1);
/** 만들기 칸의 설명은 이름을 쓰기 시작해야 나타난다(첫 화면은 한 줄). */
const typing = computed(() => fresh.value.trim() !== '');
const name = ref('');
const about = ref('');
const asking = ref<ChannelItem>();
const quota = computed(() => channelQuota(props.remaining));
/** 만들기 칸과 고치는 줄은 초안을 따로 둔다(한쪽을 고쳐도 다른 쪽 글이 바뀌지 않게). */
const fresh = ref('');
const freshAbout = ref('');
const fits = (n: string, a: string) => {
  const len = [...n.trim()].length;
  return len > 0 && len <= props.nameMax && [...a.trim()].length <= props.aboutMax;
};
const valid = computed(() => fits(name.value, about.value));
const freshValid = computed(() => fits(fresh.value, freshAbout.value));
const dto = (n: string, a: string) => ({ name: n.trim(), ...(a.trim() ? { about: a.trim() } : {}) });
const create = () => {
  if (!freshValid.value || props.busy) return;
  emit('create', dto(fresh.value, freshAbout.value));
  fresh.value = '';
  freshAbout.value = '';
};
const startEdit = (c: ChannelItem) => {
  editing.value = c.id;
  name.value = c.name;
  about.value = c.about ?? '';
};
const reset = () => {
  editing.value = undefined;
  name.value = '';
  about.value = '';
};
const submit = () => {
  if (!valid.value || props.busy) return;
  if (editing.value) emit('update', editing.value, dto(name.value, about.value));
  reset();
};
const move = (i: number, d: number) =>
  emit(
    'reorder',
    moved(props.channels, i, d).map((c) => c.id),
  );
const confirmRemove = () => {
  if (asking.value) emit('remove', asking.value.id);
  asking.value = undefined;
};
</script>
<template>
  <div class="sheet">
    <form v-if="quota.kind !== 'full'" class="add" @submit.prevent="create">
      <div class="line">
        <BIcon name="plus" :size="18" class="lead" />
        <input v-model="fresh" class="input bare" :maxlength="nameMax" :aria-label="t('feed.channel.name')" :placeholder="t('feed.channel.create')" enterkeyhint="done" />
        <BPressButton variant="primary" :disabled="!freshValid" :loading="busy && !editing" @click="create">{{ t('feed.channel.createAction') }}</BPressButton>
      </div>
      <input v-if="typing" v-model="freshAbout" class="input" :maxlength="aboutMax" :aria-label="t('feed.channel.about')" :placeholder="t('feed.channel.about')" />
      <p v-if="quota.kind === 'open'" class="b-meta hint">{{ t('feed.channel.remaining', { n: quota.left }) }}</p>
    </form>
    <p v-else class="limit" role="status"><BIcon name="lock" :size="16" />{{ t('feed.channel.limit', { max: limit }) }}</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>

    <p v-if="!channels.length" class="b-meta empty">{{ t('feed.channel.empty') }}</p>
    <section v-else class="group">
      <header class="ghead">
        <span class="b-meta">{{ t('feed.channel.count', { n: channels.length }) }}</span>
        <button type="button" v-if="canOrder" class="link" :aria-pressed="ordering" @click="ordering = !ordering; reset()">
          {{ ordering ? t('feed.channel.orderDone') : t('feed.channel.order') }}
        </button>
      </header>
      <ol class="list">
        <li v-for="(c, i) in channels" :key="c.id" :class="{ open: editing === c.id }">
          <form v-if="editing === c.id" class="edit" @submit.prevent="submit">
            <input v-model="name" class="input" :maxlength="nameMax" :aria-label="t('feed.channel.name')" data-autofocus />
            <input v-model="about" class="input" :maxlength="aboutMax" :aria-label="t('feed.channel.about')" :placeholder="t('feed.channel.about')" />
            <div class="acts-row">
              <button type="button" class="link danger" @click="asking = c">{{ t('feed.channel.removeAction') }}</button>
              <span class="grow" />
              <BPressButton variant="secondary" @click="reset">{{ t('common.action.cancel') }}</BPressButton>
              <BPressButton variant="primary" :disabled="!valid" :loading="busy" @click="submit">{{ t('feed.channel.save') }}</BPressButton>
            </div>
          </form>
          <button v-else-if="c.editable && !ordering" type="button" class="row hit" :aria-label="t('feed.channel.edit', { name: c.name })" @click="startEdit(c)">
            <span class="txt"><span class="name">#{{ c.name }}</span><span v-if="c.about" class="about">{{ c.about }}</span></span>
            <BIcon name="edit" :size="16" class="cue" />
          </button>
          <div v-else class="row">
            <span class="txt"><span class="name">#{{ c.name }}</span><span v-if="c.about" class="about">{{ c.about }}</span></span>
            <span v-if="ordering" class="move">
              <BPressButton variant="plain" shape="round" :disabled="i === 0" :label="t('feed.channel.moveUp', { name: c.name })" @click="move(i, -1)"><BIcon name="arrowUp" :size="16" /></BPressButton>
              <BPressButton variant="plain" shape="round" class="down" :disabled="i === channels.length - 1" :label="t('feed.channel.moveDown', { name: c.name })" @click="move(i, 1)"><BIcon name="arrowUp" :size="16" /></BPressButton>
            </span>
          </div>
        </li>
      </ol>
    </section>
    <Transition name="v-sheet">
      <BConfirm v-if="asking" :title="t('feed.channel.confirmTitle', { name: asking.name })" :body="t('feed.channel.confirmBody')" :action="t('feed.channel.removeAction')" :cancel="t('common.action.cancel')" @confirm="confirmRemove" @cancel="asking = undefined" />
    </Transition>
  </div>
</template>
<style scoped>
.sheet{display:flex;flex-direction:column;gap:20px;min-width:0}
.add{display:grid;gap:8px}
.line{display:flex;align-items:center;gap:8px;min-width:0;padding-left:12px;border-radius:var(--r-control);background:var(--field);border:1px solid var(--control-edge)}
.line:focus-within{border-color:var(--tint)}
.lead{flex:none;color:var(--ink-muted)}
.line :deep(.pb){flex:none;min-height:36px;margin:4px;padding:0 14px}
.input{min-height:var(--touch);box-sizing:border-box;width:100%;min-width:0;padding:0 12px;border-radius:var(--r-control);border:1px solid var(--control-edge);background:var(--field);color:var(--ink);font:inherit;font-size:var(--fs-body)}
.input.bare{flex:1;border:0;background:none;padding:0;outline:none}
.hint{margin:0 0 0 4px}
.err{margin:-8px 0 0;color:var(--danger);font-size:var(--fs-footnote)}
.limit{margin:0;display:flex;align-items:center;gap:6px;padding:12px;border-radius:var(--r-control);background:var(--tile);color:var(--ink-muted);font-size:var(--fs-footnote)}
.empty{margin:0;text-align:center;padding:24px 0}
.group{display:grid;gap:4px;min-width:0}
.ghead{display:flex;align-items:center;justify-content:space-between;min-height:32px;padding:0 4px}
.link{border:0;background:none;padding:6px 4px;font:600 var(--fs-footnote) var(--font-sans);color:var(--tint-ink);cursor:pointer;border-radius:var(--r-control)}
.link.danger{color:var(--danger)}
.list{list-style:none;margin:0;padding:0;display:grid;min-width:0}
.list > li{min-width:0;border-top:.5px solid color-mix(in srgb,var(--ink) 10%,transparent)}
.list > li:first-child{border-top:0}
.row{display:flex;align-items:center;gap:8px;min-width:0;width:100%;min-height:52px;padding:6px 4px;box-sizing:border-box;border:0;background:none;color:inherit;font:inherit;text-align:left;border-radius:var(--r-control)}
.hit{cursor:pointer;transition:background var(--dur-fast)}
.hit:active{background:var(--tile)}
@media (hover:hover){.hit:hover{background:color-mix(in srgb,var(--ink) 4%,transparent)}.hit:hover .cue{opacity:1}}
.cue{flex:none;color:var(--ink-muted);opacity:.55;transition:opacity var(--dur-fast)}
.txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;line-height:var(--lh-tight)}
.name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.about{font-size:var(--fs-footnote);color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.move{flex:none;display:flex}
.down :deep(svg){rotate:180deg}
.edit{display:grid;gap:8px;padding:10px 0 12px}
.acts-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.grow{flex:1}
</style>
