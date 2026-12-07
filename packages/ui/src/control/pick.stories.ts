import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BFileDrop, BImagePick } from '../index';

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

/** WF-002: 워크플로 파일 올리기. 맞는 파일은 이름이 뜨고, 아닌 파일은 거절된다. */
export const FileDrop: StoryObj = {
  render: () => ({
    components: { BFileDrop },
    setup() {
      const log = ref<string[]>([]);
      const pick = (fs: File[]) => (log.value = fs.map((f) => `받음: ${f.name}`));
      const reject = (ns: string[]) => (log.value = ns.map((n) => `거절: ${n}`));
      return { log, pick, reject };
    },
    template: `<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;max-width:520px">
      <div><BFileDrop label="워크플로 올리기" accept=".json,.png,.webp" hint="탭하거나 끌어 놓기" @pick="pick" @reject="reject" />
        <p v-for="l in log" :key="l">{{ l }}</p></div>
      <BFileDrop label="올리는 중" accept=".json" busy />
    </div>`,
  }),
};
