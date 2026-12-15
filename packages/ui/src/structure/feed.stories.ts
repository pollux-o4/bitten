import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BAvatarRing, BCircleRow, BFeedPost, BHeartBurst, BReactionBar } from '../index';
import { src } from './story-photo';

/** 피드 부품: 사람 링(새 글·봄·생성 중·없음, 긴 이름), 반응 줄(하트·리믹스·저장), 더블탭 하트, 조합(게시물·서클 줄). */
const meta: Meta = { title: 'Components/Structure/Photos/Feed' };
export default meta;

export const Avatar: StoryObj = {
  name: '사람 링',
  render: () => ({
    components: { BAvatarRing },
    setup: () => ({ people: ['지수', '민지', '하린', '도윤', '아주긴닉네임을쓰는사람'] }),
    template: `
      <div style="display:grid;gap:16px">
        <div style="display:flex;gap:14px;align-items:center">
          <BAvatarRing name="지수" ring="live" size="lg" />
          <BAvatarRing name="민지" ring="new" size="lg" />
          <BAvatarRing name="도윤" ring="seen" size="lg" />
          <BAvatarRing name="하린" ring="none" size="lg" />
        </div>
        <div style="display:flex;gap:10px">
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
      <div style="position:relative;width:320px;aspect-ratio:4/5;border-radius:12px;overflow:hidden;user-select:none" @dblclick="play++">
        <img :src="src" alt="" style="width:100%;height:100%;object-fit:cover;display:block" />
        <BHeartBurst :play="play" />
      </div>`,
  }),
};

export const Post: StoryObj = {
  name: '게시물 · 방장·리믹스·긴 이름·프롬프트 없음',
  render: () => ({
    components: { BCircleRow, BFeedPost },
    setup: () => ({
      src,
      people: [
        { key: 'a', name: '지수', ring: 'live' },
        { key: 'b', name: '민지' },
        { key: 'c', name: '아주긴닉네임을쓰는사람' },
        { key: 'd', name: '도윤', ring: 'seen' },
      ],
      liked: ref(true),
    }),
    template: `
      <div style="max-width:470px">
        <BCircleRow :people="people" />
        <BFeedPost name="지수" badge="방장" when="12분 전" :src="src(1)" :likes="3" prompt="neon alley at dusk, wet asphalt, cinematic, 35mm film grain, long exposure" removable />
        <BFeedPost v-model:liked="liked" name="민지" when="1시간 전" :src="src(5)" :likes="1" remix-of="지수" prompt="rainy version of the dusk alley" />
        <BFeedPost name="아주긴닉네임을쓰는사람" when="어제" :src="src(3)" />
      </div>`,
  }),
};
