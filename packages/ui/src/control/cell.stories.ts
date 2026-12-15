import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BCellField } from '../index';

const meta: Meta = { title: 'Components/Control/CellField' };
export default meta;
/** 노드 캔버스 칸 위에 겹쳐 그 자리에서 고치는 입력(WF-003). 배율 1 = 그래프 100%. */
export const Kinds: StoryObj = {
  render: () => ({
    components: { BCellField },
    setup: () => ({
      line: ref('ComfyUI'),
      area: ref('a cat in the rain'),
      find: ref(''),
      colors: { bg: '#222222', ink: '#DDDDDD', dim: '#999999' },
      opts: ['euler', 'euler_ancestral', 'dpmpp_2m', 'er_sde'],
    }),
    template: `<div style="display:grid;gap:16px;padding:16px;background:#353535;width:300px;max-width:100%;box-sizing:border-box;padding-bottom:180px">
      <div style="height:20px"><BCellField v-model="line" label="filename_prefix" kind="line" :scale="1" :colors="colors" /></div>
      <div style="height:90px"><BCellField v-model="area" label="positive_prompt" name="positive_prompt" kind="area" :scale="1" :colors="colors" /></div>
      <div style="height:20px"><BCellField v-model="find" label="sampler_name" kind="pick" :scale="1" :colors="colors" :options="opts" current="er_sde" /></div>
    </div>`,
  }),
};
