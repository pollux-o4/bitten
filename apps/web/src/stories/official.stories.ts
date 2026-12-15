import { API, apiPath } from '@bitten/contracts';
import { computed, ref } from 'vue';
import App from '../App.vue';
import { CATALOG_ITEM, useOfficialTemplates } from '../lib/officialTemplates';
import { createTemplateFinder, noFilter } from '../lib/templateFilter';
import ModelLinkPicker from '../views/ModelLinkPicker.vue';
import TemplateFilterSheet from '../views/TemplateFilterSheet.vue';
import TemplateSheet from '../views/TemplateSheet.vue';
import { scenario } from './scenario';

// WF-002 공식 템플릿 찾기: 썸네일 카드 격자 · 분류 칩 · 자세히 시트를 가짜 host 위에서 띄운다.
const TEMPLATES = CATALOG_ITEM;
const press =
  (label: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    for (let i = 0; i < 40; i++) {
      const btn = [...canvasElement.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent?.trim() === label,
      );
      if (btn) return btn.click();
      await new Promise((r) => setTimeout(r, 50));
    }
  };

export default {
  title: 'App/방장/워크플로/공식 템플릿',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'WF-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Templates = {
  name: '공식 템플릿 찾기 · 카드 격자',
  loaders: [scenario('idle', 'workflow', TEMPLATES)],
};
export const TemplatesVideo = {
  name: '공식 템플릿 찾기 · 분류(영상)',
  loaders: [scenario('idle', 'workflow', TEMPLATES)],
  play: press('영상1'),
};
/** 정렬과 필터 시트: 휴대폰은 아래에서, 넓은 화면은 버튼 아래. */
export const TemplatesFilter = {
  name: '공식 템플릿 · 정렬과 필터 시트',
  loaders: [scenario('idle', 'workflow')],
  render: () => ({
    components: { TemplateFilterSheet },
    setup() {
      const official = useOfficialTemplates(ref('local'), async () => {});
      const find = ref(noFilter());
      find.value.picks.tasks = ['text'];
      const finder = computed(() => createTemplateFinder(official.items.value));
      const answer = computed(() => finder.value.ask(find.value));
      return { items: official.items, find, finder, answer };
    },
    template: '<TemplateFilterSheet v-if="items.length" v-model:find="find" :finder="finder" :answer="answer" />',
  }),
};
/** 카드를 누르면 올라오는 자세히 시트: 빠진 모델(파일마다 받기)과 할 일 하나. */
export const TemplateDetail = {
  name: '공식 템플릿 · 자세히 시트(빠진 모델)',
  loaders: [scenario('idle', 'workflow')],
  render: () => ({
    components: { TemplateSheet },
    setup() {
      const official = useOfficialTemplates(ref('local'), async () => {});
      const item = computed(() => official.items.value.find((i) => i.path === 'image/flux_dev.json'));
      const thumb = apiPath(API.officialThumb, { id: 'local', file: 'flux_dev-1.webp' });
      return { official, item, thumb };
    },
    template: '<TemplateSheet v-if="item" :item="item" :official="official" :thumb="thumb" />',
  }),
};
/** 내 파일 연결: 종류 폴더 맨 위(하위 폴더 줄 → 맨 위 파일). 폴더 줄을 누르면 그 안으로(폴더 안 상태·흔들림은 e2e ui_006_link_picker_push). */
export const LinkPicker = {
  name: '공식 템플릿 · 내 파일 연결(폴더별)',
  loaders: [scenario('idle', 'workflow')],
  render: () => ({
    components: { ModelLinkPicker },
    setup() {
      const official = useOfficialTemplates(ref('local'), async () => {});
      const model = computed(() =>
        official.items.value
          .find((i) => i.path === 'image/flux_dev.json')
          ?.models.find((m) => m.directory === 'text_encoders'),
      );
      return { official, model };
    },
    template:
      '<div style="max-width:520px;height:min(90dvh,880px);margin:auto;padding:0 20px;overflow:auto"><ModelLinkPicker v-if="model" :model="model" :official="official" /></div>',
  }),
};
