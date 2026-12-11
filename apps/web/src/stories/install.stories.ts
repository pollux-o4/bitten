import InstallPanel from '../views/InstallPanel.vue';

// 검수용(App): 앱 설치 상태(UI-002). 브라우저 신호 대신 상태를 직접 넘긴다.
export default {
  title: 'App/설정/앱 설치/설치 전',
  component: InstallPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'UI-002' },
};

export const Ready = { name: '설치 가능', args: { status: 'ready', device: 'phone' } };
export const ReadyDesktop = { name: '설치 가능 · PC', args: { status: 'ready', device: 'desktop' } };
export const Manual = { name: '브라우저 메뉴', args: { status: 'manual', device: 'phone' } };
export const Ios = { name: 'iPhone·iPad', args: { status: 'ios', device: 'phone' } };
export const Insecure = { name: 'HTTPS 아님', args: { status: 'insecure', device: 'phone' } };
