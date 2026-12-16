import UpdateNotice from '../views/UpdateNotice.vue';

// 검수용(App): 새 버전이 받아진 뒤 쉬는 순간에 한 번 뜨는 상단 알림(UI-002).
export default {
  title: 'App/공통/설치/새 버전',
  component: UpdateNotice,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
};

export const Ready = { name: '새 버전 준비됨' };
