import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BChoiceList, BCombo, BDial, BSearch, BSegmented, BWell } from '../index';

const meta: Meta = { title: 'Components/Control/Input' };
export default meta;
export const Prompt: StoryObj = {
  render: () => ({
    components: { BWell },
    setup: () => ({
      t: ref(''),
      long: ref(
        'Dark fantasy editorial poster in a lush overgrown ruin: a knight in moss-covered plate armour, '.repeat(12),
      ),
    }),
    template: `<div style="max-width:340px;padding:12px;display:grid;gap:12px"><BWell v-model="t" label="프롬프트" placeholder="어떤 장면을 만들까요?" /><BWell v-model="long" label="긴 프롬프트" data-testid="long-well" /></div>`,
  }),
};
export const Search: StoryObj = {
  render: () => ({
    components: { BSearch },
    setup: () => ({ q: ref('') }),
    template: `<div style="max-width:340px;padding:12px"><BSearch v-model="q" label="워크플로 검색" placeholder="이름으로 찾기" /></div>`,
  }),
};
export const Combo: StoryObj = {
  render: () => ({
    components: { BCombo },
    setup: () => ({
      a: ref('qwen21/Qwen-Image-2.1-viggle-turbo-v0.3-6step-int8_convrot.safetensors'),
      b: ref('old/removed.safetensors'),
      opts: [
        'qwen21/Qwen-Image-2.1-viggle-turbo-v0.3-6step-int8_convrot.safetensors',
        'z_image/z_image_turbo_int8_convrot.safetensors',
        'flux1-dev.safetensors',
      ],
    }),
    template: `<div style="display:grid;gap:16px;max-width:420px;padding:12px"><BCombo v-model="a" label="unet_name" :options="opts" /><BCombo v-model="b" label="없는 값" :options="opts" /></div>`,
  }),
};
export const Segmented: StoryObj = {
  render: () => ({
    components: { BSegmented, BChoiceList },
    setup: () => ({
      a: ref('1:1'),
      opts: ['1:1', '4:5', '9:16', '16:9'].map((v) => ({ value: v, label: v })),
      r: ref('fixed'),
      reach: [
        { value: 'fixed', label: '고정', desc: '이 값으로 실행 · 홈에 안 보임' },
        { value: 'owner', label: '나', desc: '홈에서 내가 바꿈' },
        { value: 'member', label: '친구', desc: '이미지는 친구가 바꿀 수 없음', disabled: true },
      ],
    }),
    // 짧은 낱말 하나 고르기는 BSegmented, 뜻을 읽어야 고르는 하나 고르기는 BChoiceList.
    template: `<div style="display:grid;gap:24px;max-width:340px;padding:12px"><BSegmented v-model="a" label="비율" :options="opts" /><BChoiceList v-model="r" label="누가 바꾸나" :options="reach" /></div>`,
  }),
};
export const Dials: StoryObj = {
  render: () => ({
    components: { BDial },
    setup: () => ({ r: ref('4:5'), n: ref(2), s: ref(28) }),
    template: `<div style="display:flex;gap:16px;padding:12px"><BDial v-model="r" label="비율" :options="['1:1','4:5','16:9']" /><BDial v-model="n" label="장" :options="[1,2,4]" /><BDial v-model="s" label="스텝" :options="[20,28,40]" /></div>`,
  }),
};
