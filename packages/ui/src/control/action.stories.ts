import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import {
  BChip,
  BFileButton,
  BIcon,
  BInkList,
  BMenu,
  BMenuItem,
  BPalette,
  BPressButton,
  BSegmented,
  BToggle,
} from '../index';

const meta: Meta = { title: 'Components/Control/Action' };
export default meta;
export const Buttons: StoryObj = {
  render: () => ({
    // 끝의 더보기(⋯): 드문 동작을 모아 단추 위로 뜨는 BMenu(오른쪽 아래 단추에서 자라고 Esc·바깥 누르기로 닫힘)
    components: { BIcon, BPressButton, BMenu, BMenuItem },
    template: `<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;padding:220px 12px 12px"><BPressButton variant="primary">생성</BPressButton><BPressButton>다시</BPressButton><BPressButton shape="round" label="즐겨찾기"><BIcon name="heart" /></BPressButton><BPressButton variant="danger">삭제</BPressButton><BPressButton disabled>비활성</BPressButton><BPressButton variant="primary" disabled>주 버튼 비활성</BPressButton><BPressButton href="#" download="a.png">내려받기 링크</BPressButton><BMenu label="더보기"><BMenuItem icon="photos" label="입력으로 쓰기" /><BMenuItem icon="lock" label="비밀 폴더로" /><BMenuItem icon="download" label="내려받기" href="#" /></BMenu></div>`,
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
// 시트(Surface) 위 잉크 문법: 하나 고르기 = 붓 밑줄, 여러 개 = 선이 개수인 목록.
export const Ink: StoryObj = {
  render: () => ({
    components: { BInkList, BSegmented },
    setup() {
      const sort = ref('a');
      const picked = ref<string[]>(['edit']);
      const toggle = (v: string) => {
        picked.value = picked.value.includes(v) ? picked.value.filter((x) => x !== v) : [...picked.value, v];
      };
      return {
        sort,
        picked,
        toggle,
        sorts: ['a', 'b', 'c'].map((value, i) => ({ value, label: ['추천', '인기', '용량 작은 순'][i] })),
        options: [
          { value: 'text', label: '글로 만들기', icon: 'quill', count: 227 },
          { value: 'edit', label: '편집', icon: 'edit', count: 175 },
          { value: 'none', label: '고를 수 없음', icon: 'sparkles', count: 0 },
        ],
      };
    },
    template: `<div style="max-width:360px;padding:12px"><BSegmented v-model="sort" label="정렬" look="ink" :options="sorts" /><BInkList :options="options" :picked="picked" @toggle="toggle" /></div>`,
  }),
};
// 파일 고르기: 버튼 모양은 BPressButton과 같고, 맞지 않는 확장자는 reject로 알린다.
export const FileButton: StoryObj = {
  render: () => ({
    components: { BFileButton },
    template: `<div style="display:flex;gap:12px"><BFileButton accept=".json" label="워크플로 가져오기">가져오기</BFileButton><BFileButton accept=".json" label="가져오는 중" busy variant="secondary">가져오기</BFileButton></div>`,
  }),
};
