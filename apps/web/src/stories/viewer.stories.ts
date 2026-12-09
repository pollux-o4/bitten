import type { WorkflowOptionDto } from '@bitten/contracts';
import { ref } from 'vue';
import { api } from '../lib/api';
import { useBitten } from '../lib/store';
import NodeSheet from '../views/NodeSheet.vue';
import ViewerOverlay from '../views/ViewerOverlay.vue';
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
    template: '<ViewerOverlay v-if="state.assets[1]" :id="state.assets[1].id" :items="state.assets" />',
  }),
};

const OPTIONS: WorkflowOptionDto[] = [];
export const Sheet = {
  name: '노드 시트',
  parameters: { spec: 'WF-002' },
  render: () => ({
    components: { NodeSheet },
    setup: () => ({ values: ref({}), options: OPTIONS }),
    template: '<NodeSheet id="3" title="KSampler" :options="options" :index="0" :total="3" v-model="values" />',
  }),
};
