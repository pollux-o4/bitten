import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BChat, BComposer, BThreadList } from '../index';
import { src } from './story-photo';

/** 메시지 부품(SHARE-011): 대화 목록(안 읽음 굵게·점, 긴 글 줄임), 대화(내 글 오른쪽, 긴 글 줄바꿈). */
const meta: Meta = { title: 'Components/Structure/Photos/Circle/Messages' };
export default meta;

export const Threads: StoryObj = {
  name: '대화 목록 · 안 읽음·긴 글',
  render: () => ({
    components: { BThreadList },
    setup: () => ({
      threads: [
        { key: 'a', name: '지수', src: src(1), last: '노을 사진 프롬프트 알려줘', when: '15분 전', unread: 2 },
        { key: 'b', name: '방장', last: '응 저녁까지 써', when: '1시간 전', unread: 0 },
        {
          key: 'c',
          name: '아주긴닉네임을쓰는친구스무자',
          last: '고양이 우주비행사 다음 편은 언제 올라와? 기다리는 중'.repeat(2),
          when: '1일 전',
          unread: 0,
        },
      ],
    }),
    template: `<div style="max-width:470px"><BThreadList :threads="threads" /></div>`,
  }),
};
export const Chat: StoryObj = {
  name: '대화 · 말풍선·보내기',
  render: () => ({
    components: { BChat },
    setup: () => ({
      messages: [
        { id: '1', text: '노을 사진 프롬프트 알려줘', when: '15분 전', mine: false },
        {
          id: '2',
          text: '노을 지는 바닷가, 필름 사진, 역광 실루엣 — 이거에 seed 고정하면 비슷하게 나와',
          when: '10분 전',
          mine: true,
        },
        { id: '3', text: 'ㄱㅅ', when: '방금', mine: false },
      ],
    }),
    template: `<div style="max-width:470px;height:520px"><BChat :messages="messages" label="메시지 보내기…" send="보내기" :max="1000"><template #note>메시지는 방장 PC에 저장되고 방장도 볼 수 있음</template></BChat></div>`,
  }),
};
export const Composer: StoryObj = {
  name: '보내기 칸 · 댓글·메시지 공통',
  render: () => ({
    components: { BComposer },
    template: `<div style="max-width:470px;display:grid;gap:16px"><BComposer label="댓글 달기…" send="게시" :max="300" /><BComposer label="메시지 보내기…" send="보내기" :max="1000" busy /></div>`,
  }),
};
