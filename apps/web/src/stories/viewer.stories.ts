import type { WorkflowOptionDto } from '@bitten/contracts';
import { ref } from 'vue';
import { api } from '../lib/api';
import { provideGallery } from '../lib/gallery-port';
import { ownerGallery } from '../lib/owner-gallery';
import { useBitten } from '../lib/store';
import AssetInfoEdit from '../views/AssetInfoEdit.vue';
import OwnerViewerTools from '../views/OwnerViewerTools.vue';
import ToolButton from '../views/ToolButton.vue';
import ViewerOverlay from '../views/ViewerOverlay.vue';
import WorkflowInspector from '../views/WorkflowInspector.vue';
import { VIEWER_EXTREMES } from './extremes';
import { scenario } from './scenario';

// 검수용: 겹침 화면을 직접 띄운다(App 경로로는 클릭이 필요해 상태가 흔들린다).
export default {
  title: 'App/공통/갤러리/뷰어',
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
  // 방장 = App이 꽂는 방장 PC 일(정보 고치기·입력으로 쓰기·즐겨찾기·이동)까지.
  render: () => ({
    components: { ViewerOverlay, AssetInfoEdit, OwnerViewerTools, ToolButton },
    setup: () => {
      provideGallery(ownerGallery());
      const { state } = useBitten();
      return { state };
    },
    template: `<ViewerOverlay v-if="state.assets[0]" :id="state.assets[0].id" :items="state.assets">
      <template #info="{ photo }"><AssetInfoEdit :asset="photo" /></template>
      <template #continue><ToolButton icon="photos" label="입력으로 쓰기" /></template>
      <template #tools="{ photo, move }"><OwnerViewerTools :photo="photo" :move="move" /></template>
    </ViewerOverlay>`,
  }),
};

/** 극한 값(CDD): 워크플로 JSON을 통째 붙인 프롬프트·극단 비율. e2e 시드와 같은 원본(extremes.ts). */
export const ViewerExtreme = {
  name: '뷰어 · 극한 프롬프트·비율',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      useBitten().state.assets = (await api.assets())
        .slice(0, VIEWER_EXTREMES.length)
        .map((a, i) => ({ ...a, ...VIEWER_EXTREMES[i] }));
    },
  ],
  render: Viewer.render.bind(null),
};

/** GEN-001 실제 프롬프트: 짧은 요청 ↔ 인핸서가 늘린 실제 글을 골라 본다. */
export const ViewerEnhanced = {
  name: '뷰어 · 요청과 실제 프롬프트',
  loaders: [
    async () => {
      await scenario('idle', 'gallery')();
      const [first, ...rest] = await api.assets();
      useBitten().state.assets = first ? [{ ...first, ...VIEWER_EXTREMES.at(-1) }, ...rest] : [];
    },
  ],
  render: Viewer.render.bind(null),
};

/** GAL-001 5: 참여자 = 같은 뷰어, 꽂는 방장 일 없이 내려받기·이어 만들기만. */
export const ViewerMember = {
  name: '뷰어 · 참여자(같은 화면)',
  loaders: Viewer.loaders,
  render: () => ({
    components: { ViewerOverlay },
    setup: () => {
      const port = ownerGallery();
      provideGallery({ ...port, role: 'member' });
      const { state } = useBitten();
      return { state };
    },
    template: '<ViewerOverlay v-if="state.assets[0]" :id="state.assets[0].id" :items="state.assets" />',
  }),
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
