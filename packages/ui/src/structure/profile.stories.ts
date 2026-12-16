import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BPressButton, BProfileGrid, BProfileHead } from '../index';
import { src } from './story-photo';

/** 프로필 부품(SHARE-009): 머리(아바타 그림·첫 글자, 긴 이름·소개), 3칸 격자(가득·빈). */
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
