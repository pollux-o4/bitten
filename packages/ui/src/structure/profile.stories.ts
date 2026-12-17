import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BCircleRow, BPressButton, BProfileGrid, BProfileHead, BStoryViewer, type StoryPerson } from '../index';
import { src } from './story-photo';

/** 프로필 부품(SHARE-009): 머리(아바타 그림·첫 글자, 긴 이름·소개), 3칸 격자(가득·빈), 스토리 보기(SHARE-015: 진행 막대·탭 넘김·길게 눌러 멈춤·아래로 닫기·좌우로 사람, 그림 없는 글·긴 이름). */
const meta: Meta = { title: 'Components/Structure/Photos/Circle/Profile' };
export default meta;

export const Head: StoryObj = {
  name: '머리 · 그림 아바타·첫 글자·긴 소개',
  render: () => ({
    components: { BProfileHead, BPressButton },
    setup: () => ({ src }),
    template: `
      <div style="max-width:470px;display:grid;gap:24px">
        <BProfileHead name="민지" :src="src(4)" bio="노을 수집가 · 매일 한 장" :posts="12">
          <template #actions><BPressButton variant="secondary">프로필 편집</BPressButton></template>
        </BProfileHead>
        <BProfileHead name="아주긴닉네임을쓰는친구스무자" bio="고양이 우주비행사만 그림. 가끔 픽사 스타일, 가끔 지브리 스타일, 요청 받으면 리믹스도 해 줌" :posts="0" />
      </div>`,
  }),
};
export const Grid: StoryObj = {
  name: '격자 · 3칸 4:5 · 사라진 칸 · 빈',
  render: () => ({
    components: { BProfileGrid },
    setup: () => ({ items: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), src: src(n), alt: `그림 ${n}` })) }),
    template: `
      <div style="max-width:470px;display:grid;gap:24px">
        <BProfileGrid :items="items" />
        <BProfileGrid :items="[...items.slice(0, 2), { id: 'gone', src: 'data:image/png;base64,AA', alt: '지워진 그림' }]" gone-label="볼 수 없는 글 · 눌러서 저장 해제" />
        <BProfileGrid :items="[]"><template #empty><p>아직 올린 그림 없음</p></template></BProfileGrid>
      </div>`,
  }),
};

const storyPeople = (): StoryPerson[] => [
  {
    key: 'j',
    name: '지수',
    start: 1,
    fresh: true,
    items: [
      { key: 'j1', kind: 'image', src: src(0), alt: '첫 그림', when: '3시간' },
      { key: 'j2', kind: 'image', src: src(1), alt: '둘째 그림', when: '1시간', liked: true },
      { key: 'j3', kind: 'image', text: '오늘 렌더 설정 공유합니다\nsteps 30 · cfg 4.5', when: '20분' },
    ],
  },
  {
    key: 'h',
    name: '아주긴닉네임을쓰는사람의두번째계정',
    start: 0,
    fresh: true,
    items: [{ key: 'h1', kind: 'image', src: src(2), alt: '세로 그림', when: '5분' }],
  },
];
/** 열림·좌우 쓸기·키보드를 직접 해 보는 자리. 닫으면 다시 여는 버튼이 남는다. */
export const Story: StoryObj = {
  name: '스토리 보기 · 진행 막대·탭 넘김·길게 눌러 멈춤·아래로 닫기',
  render: () => ({
    components: { BCircleRow, BStoryViewer },
    setup() {
      const people = ref(storyPeople());
      const open = ref<{ lane: number; origin: DOMRect | undefined }>();
      const seen = ref<string[]>([]);
      const row = () =>
        people.value.map((p) => ({
          key: p.key,
          name: p.name,
          ring: seen.value.includes(p.items.at(-1)?.key ?? '') ? 'seen' : 'new',
        }));
      const select = (k: string, from: HTMLElement | null) => {
        open.value = {
          lane: people.value.findIndex((p) => p.key === k),
          origin: from?.querySelector('.face')?.getBoundingClientRect(),
        };
      };
      const like = (k: string, on: boolean) => {
        for (const p of people.value) for (const it of p.items) if (it.key === k) it.liked = on;
      };
      return { people, open, seen, row, select, like };
    },
    template: `
      <div style="max-width:470px">
        <BCircleRow :people="row()" @select="select" />
        <p data-testid="seen">{{ seen.join(',') }}</p>
        <BStoryViewer v-if="open" :people="people" :lane="open.lane" :origin="open.origin"
          @seen="(_, k) => seen.includes(k) || seen.push(k)" @like="like" @close="open = undefined" />
      </div>`,
  }),
};
/** 처음부터 열린 상태(시각 검사용). */
export const StoryOpen: StoryObj = {
  name: '스토리 보기 · 열린 상태',
  render: () => ({
    components: { BStoryViewer },
    setup: () => ({ people: storyPeople() }),
    template: `<BStoryViewer :people="people" :lane="0" />`,
  }),
};
