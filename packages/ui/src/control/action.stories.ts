import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BChip, BFileButton, BIcon, BPalette, BPressButton, BToggle } from '../index';

const meta: Meta = { title: 'Components/Control/Action' };
export default meta;
export const Buttons: StoryObj = {
  render: () => ({
    components: { BIcon, BPressButton },
    template: `<div style="display:flex;gap:16px;flex-wrap:wrap;padding:12px"><BPressButton variant="primary">생성</BPressButton><BPressButton>다시</BPressButton><BPressButton shape="round" label="즐겨찾기"><BIcon name="heart" /></BPressButton><BPressButton variant="danger">삭제</BPressButton><BPressButton disabled>비활성</BPressButton><BPressButton variant="primary" disabled>주 버튼 비활성</BPressButton><BPressButton href="#" download="a.png">내려받기 링크</BPressButton></div>`,
  }),
};
export const ChipsAndToggle: StoryObj = {
  render: () => ({
    components: { BChip, BToggle },
    setup: () => ({ f: ref('전체'), on: ref(true) }),
    template: `<div style="display:flex;gap:10px;align-items:center;padding:12px"><BChip v-for="c in ['전체','영상','♥']" :key="c" :pressed="f===c" @toggle="f=c">{{ c }}</BChip><BToggle v-model="on" label="원격 접속" /></div>`,
  }),
};
// 갈래 하나 고르기: 홈 하나에 돌 하나. 다시 누르면 풀리고, 0개인 갈래는 고를 수 없다.
export const Palette: StoryObj = {
  render: () => ({
    components: { BPalette },
    setup: () => ({
      v: ref<string | undefined>('video'),
      options: [
        { value: 'image', label: '이미지', icon: 'landscape', count: 309 },
        { value: 'video', label: '영상', icon: 'film', count: 243 },
        { value: 'audio', label: '소리', icon: 'wave', count: 41 },
        { value: '3d', label: '3D', icon: 'cube', count: 0 },
        { value: 'llm', label: '글', icon: 'quill', count: 21 },
      ],
    }),
    template: `<div style="max-width:360px;padding:12px"><BPalette v-model="v" label="분류" :options="options" /></div>`,
  }),
};
// 파일 고르기: 버튼 모양은 BPressButton과 같고, 맞지 않는 확장자는 reject로 알린다.
export const FileButton: StoryObj = {
  render: () => ({
    components: { BFileButton },
    template: `<div style="display:flex;gap:12px"><BFileButton accept=".json" label="워크플로 가져오기">가져오기</BFileButton><BFileButton accept=".json" label="가져오는 중" busy variant="secondary">가져오기</BFileButton></div>`,
  }),
};
