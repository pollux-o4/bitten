import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BDisclosure, BListGroup, BListRow } from '../index';

const meta: Meta = { title: 'Components/Structure/List' };
export default meta;
export const Grouped: StoryObj = {
  render: () => ({
    components: { BListGroup, BListRow },
    setup: () => ({ open: ref(true), shut: ref(false) }),
    template: `<div style="display:grid;gap:12px;max-width:520px;padding:12px">
      <BListGroup v-model:open="open" title="bitten" icon="folder" :count="2" collapsible>
        <BListRow title="head-swap" meta="교체 · 오늘" icon="swap" />
        <BListRow title="t2i-krea2-turbo-아주-긴-이름은-말줄임으로-끝난다" meta="생성 · 3일 전" icon="sparkles" />
      </BListGroup>
      <BListGroup v-model:open="shut" title="Common" icon="folder" :count="14" collapsible />
      <BListGroup title="고정 묶음"><BListRow title="clear-cache" icon="settings" /></BListGroup>
    </div>`,
  }),
};
export const Disclosure: StoryObj = {
  render: () => ({
    components: { BDisclosure },
    setup: () => ({ a: ref(true), b: ref(false) }),
    template: `<div style="display:grid;gap:12px;max-width:520px;padding:12px">
      <BDisclosure v-model:open="a" title="모델" color="#335" :count="3"><p>본문</p></BDisclosure>
      <BDisclosure v-model:open="b" title="접힌 구획" :count="5"><p>본문</p></BDisclosure>
    </div>`,
  }),
};
