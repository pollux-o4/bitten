import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BDisclosure, BFolderShelf, BIcon, BListGroup, BListRow, BPressButton } from '../index';

const meta: Meta = { title: 'Components/Structure/List' };
export default meta;
export const Grouped: StoryObj = {
  render: () => ({
    components: { BIcon, BListGroup, BListRow, BPressButton },
    setup: () => ({ open: ref(true), shut: ref(false) }),
    template: `<div style="display:grid;gap:12px;max-width:520px;padding:12px">
      <BListGroup v-model:open="open" title="bitten" icon="folder" :count="2" collapsible>
        <BListRow title="head-swap" meta="교체 · 오늘" icon="swap" />
        <BListRow title="t2i-krea2-turbo-아주-긴-이름은-말줄임으로-끝난다" meta="생성 · 3일 전" icon="sparkles" />
      </BListGroup>
      <BListGroup v-model:open="shut" title="Common" icon="folder" :count="14" collapsible />
      <BListGroup title="동작 있는 묶음" icon="folder" :count="1" collapsible>
        <template #actions><BPressButton variant="plain" shape="round" label="폴더 관리"><BIcon name="more" :size="18" /></BPressButton></template>
        <BListRow title="head-swap" meta="교체 · 오늘" icon="swap"><template #actions><BPressButton variant="plain" shape="round" label="head-swap 관리"><BIcon name="more" :size="18" /></BPressButton></template></BListRow>
      </BListGroup>
      <BListGroup title="여러 개 고르기"><BListRow title="head-swap" meta="교체" :checked="open" @select="open = !open" /><BListRow title="upscale" :checked="false" /></BListGroup>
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

export const FolderShelf: StoryObj = {
  render: () => ({
    components: { BFolderShelf, BListGroup, BListRow },
    setup: () => ({
      open: ref('portraits'),
      folders: [
        { dir: 'portraits', count: 3 },
        { dir: 'landscapes', count: 1 },
        { dir: 'video', count: 2 },
      ],
    }),
    template: `<BFolderShelf v-model="open" :folders="folders"><template #default="{ dir }">
      <BListGroup :title="dir" icon="folder"><BListRow v-for="n in 3" :key="n" :title="dir + ' ' + n" meta="생성" icon="sparkles" /></BListGroup>
    </template></BFolderShelf>`,
  }),
};
