<script setup lang="ts">
import { BIcon, BPressButton, BTile, t } from '@bitten/ui';
import { computed } from 'vue';
import { HELP, splitNames } from '../lib/help';
import { useRouteItem } from '../lib/nav';

/** HELP-001: 설정 › 도움말. 목록 → 본문. 글은 docs/tutorials 그대로(앱이 문장을 만들지 않는다). */
const emit = defineEmits<{ back: [] }>();
const { item, open, close } = useRouteItem('help');
const doc = computed(() => HELP.find((h) => h.id === item.value));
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
        <li v-for="(step, i) in doc.steps" :key="i">
          <template v-for="(p, j) in splitNames(step)" :key="j"><strong v-if="p.name" class="name">{{ p.text }}</strong><template v-else>{{ p.text }}</template></template>
        </li>
      </ol>
      <BPressButton variant="secondary" class="start" :href="`#${doc.screen}`">{{ t('help.action.open') }}</BPressButton>
    </article>

    <ul v-else class="list">
      <li v-for="h in HELP" :key="h.id">
        <BTile :span="4" class="row" role="button" tabindex="0" @click="open(h.id)" @keydown.enter="open(h.id)">
          <span class="row__title">{{ h.title }}</span>
          <span class="b-meta">{{ t('help.steps.count', { count: h.steps.length }) }}</span>
        </BTile>
      </li>
    </ul>
  </section>
</template>
<style scoped>
.view{max-width:720px;margin-inline:auto}
.head{display:flex;align-items:center;gap:10px;position:sticky;top:0;background:var(--canvas);z-index:2}
.back{transform:rotate(180deg)}
.grow{padding-block:.2em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer}
.row__title{font-size:var(--fs-body);font-weight:650}
.steps{margin:0;padding-inline-start:1.4em;display:grid;gap:12px;font-size:var(--fs-body);line-height:1.6}
.name{font-weight:700}
.start{margin-top:20px}
</style>
