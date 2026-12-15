import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { BAvatarRing, BCountBadge, BPageBar } from '../index';

/** 피드 안 쪽 머리(BPageBar): 맨 위(큰 제목·동작, 바깥 탭이 이름을 말하면 quiet) · 들어간 쪽(뒤로·제목) · 대화(사람 머리) · 긴 제목. 표시는 BCountBadge(수·점). */
const meta: Meta = { title: 'Components/Structure/Photos/Circle/Head' };
export default meta;

const feedActs = [
  { id: 'compose', label: '올리기', icon: 'plus' },
  { id: 'activity', label: '활동, 새 소식', icon: 'heart', dot: true },
  { id: 'inbox', label: '메시지, 안 읽음 3', icon: 'send', badge: 3 },
];

export const Bars: StoryObj = {
  name: '머리 · 맨 위·들어간 쪽·대화·긴 제목',
  render: () => ({
    components: { BAvatarRing, BPageBar },
    setup: () => ({ feedActs, compose: [{ id: 'compose', label: '새 메시지', icon: 'edit' }] }),
    template: `
      <div style="display:grid;gap:12px;max-width:470px">
        <BPageBar title="피드" :actions="feedActs" />
        <BPageBar title="피드" quiet :actions="feedActs" />
        <BPageBar title="메시지" back="뒤로" :actions="compose" />
        <BPageBar back="뒤로" :actions="[{ id: 'lock', label: '안전 번호', icon: 'lock' }]">
          <template #title><span style="display:flex;align-items:center;gap:10px;font-weight:650"><BAvatarRing name="지수" size="sm" ring="none" />지수</span></template>
        </BPageBar>
        <BPageBar title="아주아주긴닉네임을쓰는사람의프로필이름이끝없이이어짐" back="뒤로" />
      </div>`,
  }),
};

export const Badges: StoryObj = {
  name: '표시 · 수·99+·점·없음',
  render: () => ({
    components: { BCountBadge },
    template: `
      <div style="display:flex;gap:28px;padding:12px">
        <span v-for="(p, i) in [{ count: 3 }, { count: 120 }, { dot: true }, {}]" :key="i" style="position:relative;display:inline-block;width:24px;height:24px;border-radius:6px;background:var(--meter-track)">
          <BCountBadge v-bind="p" />
        </span>
      </div>`,
  }),
};
