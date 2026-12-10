import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BConfirm, BGlassBar, BModalSheet, BPressButton, BSheet, BToast } from '../index';

const meta: Meta = { title: 'Components/Surface/Glass' };
export default meta;
const bg =
  'position:relative;width:min(360px,100%);height:420px;border-radius:32px;overflow:hidden;background:radial-gradient(circle at 30% 30%,#f4a261,transparent 70%),conic-gradient(from 40deg,#3a86ff,#f4a261,#3a86ff)';
export const TabBar: StoryObj = {
  render: () => ({
    components: { BGlassBar },
    setup: () => ({
      cur: ref('home'),
      items: [
        { id: 'home', label: '홈' },
        { id: 'gallery', label: '갤러리' },
        { id: 'workflow', label: '워크플로' },
        { id: 'models', label: '모델' },
      ],
    }),
    template: `<div style="${bg}"><BGlassBar :items="items" :current="cur" @select="cur=$event" style="position:absolute;left:16px;right:16px;bottom:20px" /></div>`,
  }),
};
export const ViewerSheet: StoryObj = {
  render: () => ({
    components: { BSheet, BPressButton },
    template: `<div style="${bg}"><BSheet label="이미지 정보" style="position:absolute;left:8px;right:8px;bottom:8px"><p style="margin:0 0 12px">비 내린 네온 골목 · FLUX.1 dev · 18.2s</p><div style="display:flex;gap:8px;justify-content:space-between"><BPressButton variant="on-glass" shape="round" label="즐겨찾기">♡</BPressButton><BPressButton variant="primary">↻ 다시</BPressButton><BPressButton variant="on-glass" shape="round" label="삭제">⌫</BPressButton></div></BSheet></div>`,
  }),
};
export const Toast: StoryObj = {
  render: () => ({
    components: { BToast },
    template: `<div style="${bg}"><BToast message="1장을 숨겼어요" action="되돌리기" style="position:absolute;left:16px;right:16px;bottom:20px" /></div>`,
  }),
};
// 뒤 화면을 잠그는 시트: 휴대폰은 아래에서(머리글을 끌어내려 닫기), 넓은 화면은 팝오버.
export const ModalSheet: StoryObj = {
  render: () => ({
    components: { BModalSheet, BPressButton },
    setup: () => ({ open: ref(true) }),
    template: `<div style="${bg}"><BPressButton @click="open=true">열기</BPressButton><Transition name="v-sheet"><BModalSheet v-if="open" title="정렬과 필터" close-label="닫기" @close="open=false"><p>내용</p><template #foot><BPressButton variant="primary" @click="open=false">12개 보기</BPressButton></template></BModalSheet></Transition></div>`,
  }),
};
// 되돌릴 수 없는 동작 확인: 무엇을 몇 장 지우는지 제목에, 위험 버튼 위·취소 아래(엄지 자리).
export const Confirm: StoryObj = {
  render: () => ({
    components: { BConfirm },
    template: `<div style="${bg}"><BConfirm title="2장을 영구 삭제할까요?" body="이 기기에서 지워지고 되돌릴 수 없어요." action="영구 삭제" cancel="취소" /></div>`,
  }),
};
