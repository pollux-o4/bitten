import type { WorkflowOptionDto } from '@bitten/contracts';
import { ref } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';
import ViewerOverlay from '../views/ViewerOverlay.vue';
import WorkflowInspector from '../views/WorkflowInspector.vue';
import { scenario } from './scenario';

// 검수용: 겹침 화면을 직접 띄운다(App 경로로는 클릭이 필요해 상태가 흔들린다).
export default {
  title: 'App/갤러리/뷰어·시트',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'GAL-001' },
};

export const Viewer = {
  name: '뷰어 · 사진',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      useBitten().state.assets = await api.assets();
    },
  ],
  render: () => ({
    components: { ViewerOverlay },
    setup: () => {
      const { state } = useBitten();
      return { state };
    },
    template: '<ViewerOverlay v-if="state.assets[0]" :id="state.assets[0].id" :items="state.assets" />',
  }),
};

/** 극한 값(CDD): 워크플로 JSON을 통째 붙인 프롬프트·극단 비율. 시드는 e2e와 같은 원본을 쓴다. */
const WORKFLOW_PROMPT = JSON.stringify(
  Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [
      String(i),
      {
        class_type: 'CreateBoundingBoxes',
        inputs: { desc: `A knight in moss-covered armour, line ${i}\n"ALL THAT FADES"` },
      },
    ]),
  ),
);
export const ViewerExtreme = {
  name: '뷰어 · 극한 프롬프트·비율',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      const EXTREME = [
        { prompt: WORKFLOW_PROMPT, model: 'very-long-model-name-without-any-breaks-'.repeat(4) },
        { prompt: 'x'.repeat(3000), width: 4096, height: 256 },
        { width: 256, height: 4096 },
      ];
      useBitten().state.assets = (await api.assets()).slice(0, 3).map((a, i) => ({ ...a, ...EXTREME[i] }));
    },
  ],
  render: Viewer.render.bind(null),
};

const OPTIONS: WorkflowOptionDto[] = [];
export const Sheet = {
  name: '실행 값 인스펙터 · 고른 노드',
  parameters: { spec: 'WF-002' },
  render: () => ({
    components: { WorkflowInspector },
    setup: () => ({ values: ref({}), focus: ref('3'), hover: ref(''), options: OPTIONS, empty: new Map() }),
    template:
      '<WorkflowInspector v-model="values" v-model:focus="focus" v-model:hover="hover" :sections="[]" :titles="empty" :descs="empty" :notes="[]" :node="{ id: \'3\', title: \'KSampler\', options, index: 0 }" :total="3" :skipped="[]" :running="false" floating style="height:480px;width:min(360px,100%)" />',
  }),
};
