import SessionNotice from '../views/SessionNotice.vue';

// 검수용(App): 시간이 정해진 호스트(Colab)의 남은 시간 상단 알림(HOST-006 7).
const NOW = 1_800_000_000_000;

export default {
  title: 'App/방장/홈/Colab 세션',
  component: SessionNotice,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'HOST-006' },
};

export const Ending = {
  name: '15분 이하 남음',
  args: { endsAt: NOW + 10 * 60_000, now: NOW },
};

export const Ended = {
  name: '세션 끝남',
  args: { endsAt: NOW - 1_000, now: NOW },
};
