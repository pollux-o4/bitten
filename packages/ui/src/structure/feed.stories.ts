import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BAvatarRing, BCircleRow, BFeedPost, BHeartBurst, BPostDetail, BReactionBar } from '../index';
import { src } from './story-photo';

/** 피드 부품(민감 가림막 BSensitiveVeil 포함): 사람 링(새 글·봄·생성 중·없음, 긴 이름), 반응 줄(하트·리믹스·저장), 더블탭 하트, 조합(게시물·서클 줄). */
const meta: Meta = { title: 'Components/Structure/Photos/Circle/Feed' };
export default meta;

export const Avatar: StoryObj = {
  name: '사람 링 · 서클 줄 나·안 봄·봄·글 없음(누르면 봄으로)',
  render: () => ({
    components: { BAvatarRing, BCircleRow },
    setup: () => ({
      people: ['지수', '민지', '하린', '도윤', '아주긴닉네임을쓰는사람'],
      circle: ref([
        { key: 'me', name: 'pollux', me: true },
        { key: 'n', name: '안 봄', ring: 'new' },
        { key: 's', name: '봄', ring: 'seen' },
        { key: 'x', name: '글 없음', ring: 'none' },
      ]),
    }),
    template: `
      <div style="display:grid;gap:16px">
        <div style="max-width:470px;min-width:0">
          <BCircleRow :people="circle" @select="(k) => (circle = circle.map((p) => (p.key === k && p.ring === 'new' ? { ...p, ring: 'seen' } : p)))" />
          <button type="button" data-testid="fresh" @click="circle = circle.map((p) => (p.key === 'n' ? { ...p, ring: 'new' } : p))">새 소식 다시</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center">
          <BAvatarRing name="지수" ring="live" size="lg" />
          <BAvatarRing name="민지" ring="new" size="lg" />
          <BAvatarRing name="도윤" ring="seen" size="lg" />
          <BAvatarRing name="하린" ring="none" size="lg" />
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <BAvatarRing v-for="p in people" :key="p" :name="p" />
        </div>
      </div>`,
  }),
};

export const Reactions: StoryObj = {
  name: '반응 줄 · 하트·리믹스·저장',
  render: () => ({
    components: { BReactionBar },
    setup: () => ({ a: ref(false), b: ref(true), c: ref(true) }),
    template: `
      <div style="display:grid;gap:8px;max-width:420px">
        <BReactionBar v-model:liked="a" remixable />
        <BReactionBar v-model:liked="b" v-model:saved="c" remixable />
        <BReactionBar />
      </div>`,
  }),
};

export const Burst: StoryObj = {
  name: '더블탭 하트',
  render: () => ({
    components: { BHeartBurst },
    setup: () => ({ play: ref(1), src: src(2) }),
    template: `
      <div style="position:relative;width:min(320px,100%);aspect-ratio:4/5;border-radius:12px;overflow:hidden;user-select:none" @dblclick="play++">
        <img :src="src" alt="" style="width:100%;height:100%;object-fit:cover;display:block" />
        <BHeartBurst :play="play" />
      </div>`,
  }),
};

export const Post: StoryObj = {
  name: '게시물 · 방장·리믹스·긴 이름·프롬프트 없음·민감',
  render: () => ({
    components: { BCircleRow, BFeedPost },
    setup: () => ({
      src,
      people: [
        { key: 'a', name: '지수', ring: 'live' },
        { key: 'b', name: '민지', ring: 'new' },
        { key: 'c', name: '아주긴닉네임을쓰는사람', ring: 'new' },
        { key: 'd', name: '도윤', ring: 'seen' },
        ...['서연', '하준', '지호', '예린', '시우', '유나'].map((name) => ({ key: name, name, ring: 'seen' })),
      ],
      liked: ref(true),
    }),
    template: `
      <div style="max-width:470px">
        <BCircleRow :people="people" />
        <BFeedPost name="지수" badge="방장" when="12분 전" :src="src(1)" :likes="3" :comments="4" caption="neon alley at dusk, wet asphalt, cinematic lighting, 35mm film grain, long exposure, reflections of pink and teal signage, light rain, shallow depth of field" />
        <BFeedPost v-model:liked="liked" name="민지" when="1시간 전" :src="src(5)" :likes="1" remix-of="지수" caption="rainy version of the dusk alley" />
        <BFeedPost name="아주긴닉네임을쓰는사람" when="어제" :src="src(3)" />
        <BFeedPost name="도윤" when="2일 전" :src="src(2)" sensitive caption="민감한 콘텐츠로 올린 그림(BSensitiveVeil)" />
      </div>`,
  }),
};

export const Detail: StoryObj = {
  name: '상세 · 그림 왼쪽 대화 오른쪽(좁으면 위아래)',
  render: () => ({
    components: { BPostDetail },
    setup: () => {
      const comments = ref([
        { id: '1', who: '민지', text: '빛 번짐 미쳤다… 시드 알려줘', when: '8분 전' },
        { id: '2', who: '도윤', text: '이거 리믹스해서 비 오는 버전 올림', when: '5분 전' },
      ]);
      const add = (text: string) => comments.value.push({ id: String(Date.now()), who: '나', text, when: '방금' });
      return { src, comments, add, liked: ref(false) };
    },
    template: `
      <div style="max-width:1040px;border:1px solid color-mix(in srgb,currentColor 12%,transparent)">
        <BPostDetail v-model:liked="liked" name="지수" badge="방장" when="12분 전" :src="src(1)" :likes="3" caption="neon alley at dusk, wet asphalt, cinematic, 35mm film grain" :comments="comments" removable @comment="add" />
      </div>`,
  }),
};
