<script setup lang="ts">
import { BBentoGrid, BEmpty, BMediaTile, BPressButton, BTile, BWell, t } from '@bitten/ui';
import { computed } from 'vue';
import { hostName, memberApi } from '../lib/share-api';
import { useMemberSession } from '../lib/use-member-session';
import JoinPanel from './JoinPanel.vue';

/** SHARE-001 참여자 앱(그리기만). 갈래·호출은 useMemberSession, 제공자 화면(App)과 섞지 않는다. */
const host = hostName();
const { step, busy, name, workflows, values, jobs, join, make, retry } = useMemberSession();
const phase = computed(() => step.value.phase);
const gate = computed(() =>
  phase.value === 'invite' || phase.value === 'expired' || phase.value === 'offline' ? phase.value : undefined,
);
</script>
<template>
  <main class="member">
    <BBentoGrid v-if="gate">
      <JoinPanel :state="gate" :host="host" :busy="busy" @join="join" @retry="retry" />
    </BBentoGrid>
    <section v-else-if="phase === 'in'" class="view">
      <header class="head">
        <h1>{{ t('share.mine.hello', { name }) }}</h1>
      </header>
      <BBentoGrid>
        <BTile v-for="w in workflows" :key="w.id" :span="4" :label="w.name">
          <form class="run" @submit.prevent="make(w)">
            <BWell v-for="k in w.exposed" :key="k" v-model="values[w.id]![k]!" :label="k" :rows="2" :placeholder="k" />
            <BPressButton variant="primary" :loading="busy" @click="make(w)">{{ t('share.mine.make') }}</BPressButton>
          </form>
        </BTile>
        <BEmpty v-if="!workflows.length" icon="workflow" size="inline">{{ t('share.mine.noWorkflow', { host }) }}</BEmpty>
        <p v-if="step.notice" class="b-meta" role="alert">{{ t(step.notice) }}</p>
      </BBentoGrid>
      <h2 class="mine">{{ t('share.mine.title') }}</h2>
      <BBentoGrid>
        <template v-for="j in jobs" :key="j.id">
          <BMediaTile v-for="a in j.assetIds" :key="a" :src="memberApi.fileUrl(a)" :alt="j.prompt || t('share.mine.title')" :span="2" />
          <BTile v-if="!j.assetIds.length" :span="2" role="status">{{ t(j.status === 'failed' ? 'share.mine.failed' : 'share.mine.waiting') }}</BTile>
        </template>
        <BEmpty v-if="!jobs.length" icon="photos" size="inline">{{ t('share.mine.none') }}</BEmpty>
      </BBentoGrid>
    </section>
  </main>
</template>
<style scoped>
.member{min-height:100dvh;padding:calc(var(--shell-top) + 8px) var(--pad-screen) 32px;max-width:720px;margin:0 auto;box-sizing:border-box}
.head{margin:8px 4px 16px}
h1{font-size:var(--fs-display);font-weight:800;letter-spacing:var(--track-display);line-height:1.05;margin:0;overflow-wrap:anywhere}
.mine{font-size:var(--fs-title);margin:24px 4px 12px}
.run{display:grid;gap:var(--gap-tile)}
</style>
