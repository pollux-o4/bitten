import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BInfo, BPressButton, BTooltip } from '../index';

const meta: Meta = { title: 'Components/Surface/Info' };
export default meta;

// 설명은 필요할 때만: ? 를 누르면 그 아래로 풍선이 내려온다(바깥 누름·Esc로 닫힘).
export const Info: StoryObj = {
  render: () => ({
    components: { BInfo },
    template: `<p style="display:flex;align-items:center;gap:4px;margin:24px"><b>이미지 변환기 불러오기</b><BInfo label="이미지 변환기 불러오기 설명" text="작업 데이터를 실제 이미지로 바꾸는 변환기(VAE) 파일 불러오기" /></p>`,
  }),
};
// 도움말 풍선: 브라우저 기본 title 대신 data-tip. 잘린 글·아이콘 버튼에만 뜬다.
export const Tooltip: StoryObj = {
  render: () => ({
    components: { BPressButton, BTooltip },
    template: `<div style="display:flex;gap:12px;padding:24px"><BPressButton shape="round" label="즐겨찾기" data-tip="즐겨찾기">♡</BPressButton><BPressButton shape="round" label="삭제" data-tip="삭제">⌫</BPressButton><BTooltip /></div>`,
  }),
};
