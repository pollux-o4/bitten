import InstallPanel from '../views/InstallPanel.vue';

// 검수용(App): 앱 설치 상태(UI-002). 브라우저 신호 대신 상태를 직접 넘긴다.
export default {
  title: 'App/설정/앱 설치',
  component: InstallPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'UI-002' },
};

export const Ready = { name: '설치 가능', args: { status: 'ready' } };
export const Ios = { name: 'iPhone·iPad', args: { status: 'ios' } };
export const Installed = { name: '설치됨', args: { status: 'installed' } };
export const Update = { name: '새 버전 있음', args: { status: 'update' } };
export const Insecure = { name: 'HTTPS 아님', args: { status: 'insecure' } };
