import { API } from '@bitten/contracts';
import { computed, onBeforeUnmount, ref } from 'vue';
import App from '../App.vue';
import { type RunTurn, runHistory } from '../lib/runHistory';
import WorkflowHistory from '../views/WorkflowHistory.vue';
import { scenario } from './scenario';

// WF-002 실행 기록: 상세 캔버스 오른쪽 위. 접힘(마지막 결과 + 장 수) ↔ 펼침(줄을 누르면 그때 값으로 채우고 되돌리기 토스트).
const ID = 'local:edit/head-swap.json';

export default {
  title: 'App/방장/워크플로/상세/실행 기록',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'WF-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const History = { name: '접힘 · 마지막 결과와 장 수', loaders: [scenario('workflow-history', 'workflow', ID)] };
export const HistoryOpen = {
  name: '펼침 · 누르면 그때 값으로',
  loaders: [scenario('workflow-history', 'workflow', ID)],
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    for (let i = 0; i < 40; i++) {
      const btn = canvasElement.querySelector<HTMLButtonElement>('button[aria-controls="wf-history"]');
      if (btn) return btn.click();
      await new Promise((r) => setTimeout(r, 50));
    }
  },
};
export const HistoryRunning = {
  name: '실행 중 · 둘레 링이 진행만큼',
  loaders: [scenario('workflow-history-running', 'workflow', ID)],
};

/**
 * 모션 검토용: 단추만 떼어 「대기(도는 호) → 진행 링 → 완료(링이 퍼지고 새 그림·장 수 튐)」을 되풀이한다.
 * 완료 뒤 단추를 누르면 면이 단추에서 원으로 번진다.
 */
/** 14박자(0.5초): 0~2 대기, 3~9 진행, 10~12 완료, 13 다시 대기. */
const phase = (tick: number) => (tick < 3 || tick === 13 ? 0 : tick < 10 ? (tick - 2) / 8 : undefined);
export const Motion = {
  name: '모션 · 대기 → 진행 → 완료',
  loaders: [
    async () => {
      await scenario('workflow-history', 'workflow', ID)();
      const [jobs, assets] = await Promise.all([
        fetch(API.jobs).then((r) => r.json()),
        fetch(API.assets).then((r) => r.json()),
      ]);
      return {
        all: runHistory(jobs, Array.isArray(assets) ? assets : assets.items, ID).map((turn) => ({ ...turn, note: '' })),
      };
    },
  ],
  render: (_: unknown, { loaded }: { loaded: { all: (RunTurn & { note: string })[] } }) => ({
    components: { WorkflowHistory },
    setup() {
      const n = ref(3);
      const progress = ref<number | undefined>(0);
      const turns = computed(() => loaded.all.slice(-n.value));
      let tick = 0;
      const timer = setInterval(() => {
        tick = (tick + 1) % 14;
        progress.value = phase(tick);
        if (tick === 10) n.value = n.value >= loaded.all.length ? 3 : n.value + 1;
      }, 500);
      onBeforeUnmount(() => clearInterval(timer));
      return { turns, progress };
    },
    template:
      '<div style="position:fixed;inset:0;background:var(--media-bg);display:grid;justify-items:end;align-items:start;padding:16px"><WorkflowHistory :turns="turns" :progress="progress" style="max-height:480px" /></div>',
  }),
};
