import InstallGuide from '../views/InstallGuide.vue';

// 검수용(App): 접속 직후·설정에서 여는 설치 안내(UI-002).
export default {
  title: 'App/설정/설치 안내',
  component: InstallGuide,
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
};

export const Ready = { name: '접속 직후', args: { status: 'ready', auto: true } };
export const Waiting = { name: '설치 신호 전', args: { status: 'manual', auto: true } };
export const Asked = { name: '설정에서 열기', args: { status: 'ready', auto: false } };
export const Ios = { name: 'iPhone·iPad', args: { status: 'ios', auto: false } };
