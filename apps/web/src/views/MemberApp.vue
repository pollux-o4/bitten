<script setup lang="ts">
import type { JobDto, MemberWorkflowDto } from '@bitten/contracts';
import { BBentoGrid, BEmpty, BMediaTile, BPressButton, BTile, BWell, t } from '@bitten/ui';
import { onMounted, onUnmounted, reactive, ref } from 'vue';
import { hostName, markJoined, memberApi, memberEntry, ShareError } from '../lib/share-api';
import JoinPanel from './JoinPanel.vue';

/**
 * SHARE-001 참여자 앱: 초대 링크 → 이름 → 공개 워크플로 「만들기」 → 내가 만든 그림.
 * 제공자 화면(App)과 섞지 않는다. 세션은 HttpOnly 쿠키, 401이면 내보내진 것으로 본다.
 */
type Phase = 'loading' | 'invite' | 'expired' | 'offline' | 'in';
const host = hostName();
const entry = memberEntry();
const phase = ref<Phase>('loading');
const busy = ref(false);
const name = ref('');
const workflows = ref<MemberWorkflowDto[]>([]);
const values = reactive<Record<string, Record<string, string>>>({});
const jobs = ref<JobDto[]>([]);
const failed = ref<string>();

/** 상태 코드 → 화면 갈래. 401·409·410은 다시 초대받아야 하고, 나머지는 PC가 안 닿는 것. */
function fail(e: unknown): void {
  const s = e instanceof ShareError ? e.status : 0;
  if (s === 401 || s === 409 || s === 410) {
    markJoined(false);
    phase.value = 'expired';
  } else phase.value = 'offline';
}

async function enter(): Promise<void> {
  try {
    name.value = (await memberApi.me()).name;
    workflows.value = await memberApi.workflows();
    for (const w of workflows.value) values[w.id] ??= Object.fromEntries(w.exposed.map((k) => [k, '']));
    jobs.value = await memberApi.jobs();
    phase.value = 'in';
  } catch (e) {
    fail(e);
  }
}

async function join(who: string): Promise<void> {
  if (!entry?.code) return;
  busy.value = true;
  try {
    await memberApi.join(entry.code, who);
    markJoined(true);
    history.replaceState(null, '', location.pathname); // 1회용 코드를 주소에 남기지 않는다
    await enter();
  } catch (e) {
    fail(e);
  } finally {
    busy.value = false;
  }
}

async function make(w: MemberWorkflowDto): Promise<void> {
  busy.value = true;
  failed.value = undefined;
  try {
    await memberApi.run({ workflowId: w.id, values: { ...values[w.id] } });
    jobs.value = await memberApi.jobs();
  } catch (e) {
    if (e instanceof ShareError && e.status === 429) failed.value = t('share.mine.queueFull');
    else fail(e);
  } finally {
    busy.value = false;
  }
}

async function retry(): Promise<void> {
  if (entry?.code) {
    phase.value = 'invite';
    return;
  }
  busy.value = true;
  await enter();
  busy.value = false;
}

const POLL_MS = 2_000;
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  if (entry?.code) phase.value = 'invite';
  else void enter();
  timer = setInterval(() => {
    if (phase.value === 'in' && jobs.value.some((j) => j.status === 'queued' || j.status === 'running'))
      memberApi.jobs().then((list) => (jobs.value = list), fail);
  }, POLL_MS);
});
onUnmounted(() => clearInterval(timer));
</script>
<template>
  <main class="member">
    <BBentoGrid v-if="phase === 'invite' || phase === 'expired' || phase === 'offline'">
      <JoinPanel :state="phase" :host="host" :busy="busy" @join="join" @retry="retry" />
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
        <p v-if="failed" class="b-meta" role="alert">{{ failed }}</p>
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
