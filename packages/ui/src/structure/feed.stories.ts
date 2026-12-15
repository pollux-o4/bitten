import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BAvatarRing, BHeartBurst, BReactionBar } from '../index';
import { src } from './story-photo';

/** 피드 부품: 사람 링(새 글·봄·생성 중·없음, 긴 이름), 반응 줄(하트·리믹스·저장), 더블탭 하트. */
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
