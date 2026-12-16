import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BChatPanel, BFloatDock, BGrub, type ChatTurn } from '../index';

const meta: Meta = { title: 'Components/Surface/Sheet/Chat' };
export default meta;

const frame =
  'display:flex;flex-direction:column;width:min(420px,calc(100vw - 32px));height:640px;margin:16px;border-radius:var(--r-sheet);background:var(--canvas);box-shadow:0 20px 60px color-mix(in srgb,var(--ink) 18%,transparent);overflow:hidden';
const turns: ChatTurn[] = [
  { id: 1, role: 'user', content: '노을 진 바닷가 풍경 프롬프트 써 줘' },
  {
    id: 2,
    role: 'assistant',
    thinking: '빛의 방향과 분위기를 정한다.',
    content:
      '**빛의 방향**을 먼저 정하면 좋아요.\n\n- 낮은 역광\n- 수평선은 아래 3분의 1\n\n```\ngolden hour seascape, low sun backlight, glittering waves\n```',
  },
];
const panel = (props: Record<string, unknown>) => ({
  components: { BChatPanel, BGrub },
  setup: () => ({ props }),
  template: `<div style="${frame}"><BChatPanel v-bind="props"><template #avatar="a"><BGrub v-bind="a" /></template></BChatPanel></div>`,
});

// 첫 화면: 번지는 빛 + 인사 + 시작 문장 셋.
export const Empty: StoryObj = {
  render: () =>
    panel({ title: 'Grub', subtitle: 'qwen3:8b', turns: [], starters: ['프롬프트 써 줘', '다듬어 줘', '실패하면?'] }),
};
// 대화(답 글 = BChatReply): 사용자 말풍선 · 생각 접힘 · 답 글 · 코드 블록(복사·홈에서 쓰기).
// 사진: 말풍선 위 사진 · 입력 줄 위 보낼 사진(빼기 단추) · 왼쪽 사진 붙이기(ASSIST-002).
const shot = (hue: number) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue} 80% 70%)"/><stop offset="1" stop-color="hsl(${hue + 50} 70% 40%)"/></linearGradient></defs><rect width="4" height="3" fill="url(#g)"/></svg>`)}`;
export const Conversation: StoryObj = {
  render: () =>
    panel({
      title: 'Grub',
      subtitle: 'qwen3:8b',
      turns: [{ ...turns[0], images: [shot(20)] }, ...turns.slice(1)],
      attachments: [shot(200), shot(280)],
      attachable: true,
    }),
};
// 기다림: 답 첫 글자 전 점 셋, 보내기 자리가 멈추기로.
export const Waiting: StoryObj = {
  render: () => panel({ title: 'Grub', turns: [turns[0], { id: 3, role: 'assistant', content: '' }], streaming: true }),
};
// 실패: 위험색 한 줄 + 다시 시도.
export const Failed: StoryObj = {
  render: () =>
    panel({
      title: 'Grub',
      turns: [
        turns[0],
        { id: 4, role: 'assistant', content: '', error: 'LLM 서버에 닿지 않음 · 주소와 서버 실행 확인' },
      ],
    }),
};
// 떠 있는 단추 → 같은 자리에서 패널로 자람(넓은 화면 카드 · 좁은 화면 시트).
export const FloatDock: StoryObj = {
  render: () => ({
    components: { BFloatDock, BChatPanel, BGrub },
    setup: () => ({ turns }),
    template: `<div style="height:100dvh"><BFloatDock label="Grub" open-label="Grub 열기" icon="sparkles"><BChatPanel title="Grub" :turns="turns"><template #avatar="a"><BGrub v-bind="a" /></template></BChatPanel><template #launcher><BGrub :size="40" /></template></BFloatDock></div>`,
  }),
};
