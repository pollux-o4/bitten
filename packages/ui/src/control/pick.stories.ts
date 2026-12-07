import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BImagePick } from '../index';

/** EDIT-002: 편집 입력 칸. 빈 칸 → 고르면 미리보기 → 비우기. */
const meta: Meta = { title: 'Components/Control/ImagePick' };
export default meta;
const sample = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#2a9d8f"/><circle cx="1.5" cy="1.4" r=".7" fill="#fff8"/></svg>')}`;
export const States: StoryObj = {
  render: () => ({
    components: { BImagePick },
    setup() {
      const src = ref<string>();
      const pick = (f: File) => (src.value = URL.createObjectURL(f));
      return { src, pick, sample };
    },
    template: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;max-width:420px">
      <BImagePick label="원본" hint="탭하거나 끌어 놓기" :src="src" @pick="pick" @clear="src = undefined" />
      <BImagePick label="참고" :src="sample" />
      <BImagePick label="올리는 중" :src="sample" busy />
    </div>`,
  }),
};
