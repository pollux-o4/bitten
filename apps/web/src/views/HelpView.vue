<script setup lang="ts">
import { BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { HELP, splitNames } from '../lib/help';
import { useRouteItem } from '../lib/nav';

/** HELP-001: 설정 › 도움말. 목록 → 본문. 글은 docs/tutorials 그대로(앱이 문장을 만들지 않는다). */
const emit = defineEmits<{ back: [] }>();
const { item, open, replace, close } = useRouteItem('help');
const at = computed(() => HELP.findIndex((h) => h.id === item.value));
const doc = computed(() => HELP[at.value]);
/** 다 읽으면 다음 튜토리얼로 이어 간다(목록으로 돌아가 다시 고르지 않게). 같은 자리라 기록을 늘리지 않는다. */
const next = computed(() => HELP[at.value + 1]);
const back = () => (doc.value ? close() : emit('back'));
</script>
<template>
  <section class="view">
    <header class="head safe-top">
      <BPressButton shape="round" :label="t('common.action.back')" @click="back"><BIcon name="chevron" class="back" :size="20" /></BPressButton>
      <h1 class="grow">{{ doc?.title ?? t('help.title.default') }}</h1>
    </header>

    <article v-if="doc" class="doc">
      <ol class="steps">
        <li v-for="(step, i) in doc.steps" :key="i" class="step">
          <span class="step__no" aria-hidden="true">{{ i + 1 }}</span>
          <p class="step__text"><template v-for="(p, j) in splitNames(step)" :key="j"><strong v-if="p.name" class="name">{{ p.text }}</strong><template v-else>{{ p.text }}</template></template></p>
        </li>
      </ol>
      <div class="actions">
        <BPressButton variant="primary" :href="`#${doc.screen}`">{{ t('help.action.open') }}</BPressButton>
        <BPressButton v-if="next" variant="secondary" @click="replace(next.id)">{{ t('help.action.next', { title: next.title }) }}</BPressButton>
      </div>
    </article>

    <ul v-else class="list">
      <li v-for="(h, i) in HELP" :key="h.id">
        <BTile :span="4" class="row" role="button" tabindex="0" @click="open(h.id)" @keydown.enter="open(h.id)" @keydown.space.prevent="open(h.id)">
          <span class="step__no" aria-hidden="true">{{ i + 1 }}</span>
          <span class="row__body">
            <span class="row__title">{{ h.title }}</span>
            <span class="b-meta">{{ t('help.steps.count', { count: h.steps.length }) }}</span>
          </span>
          <BIcon name="chevron" :size="18" class="row__go" />
        </BTile>
      </li>
    </ul>
  </section>
</template>
<style scoped>
/* 읽기 화면: 넓은 화면에서도 한 줄이 길어지지 않게 읽기 폭으로 묶는다. */
.view{max-width:640px;margin-inline:auto}
.head{display:flex;align-items:center;gap:10px;position:sticky;top:0;background:var(--canvas);z-index:2}
.back{transform:rotate(180deg)}
.grow{padding-block:.2em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.row{display:flex;align-items:center;gap:14px;cursor:pointer;min-height:56px}
.row__body{flex:1;min-width:0;display:grid;gap:2px}
.row__title{font-size:var(--fs-body);font-weight:650}
.row__go{opacity:.5;flex:none}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:16px}
.step{display:flex;gap:12px;align-items:flex-start}
.step__no{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--accent);color:var(--canvas);font-weight:700;font-size:var(--fs-footnote)}
.step__text{margin:0;padding-top:2px;font-size:var(--fs-body);line-height:1.6}
.name{font-weight:700}
.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:28px}
</style>
