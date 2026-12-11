import InstallPanel from '../views/InstallPanel.vue';

// 검수용(App): 설치한 뒤의 앱 설치 상태(UI-002). 브라우저 신호 대신 상태를 직접 넘긴다.
export default {
  title: 'App/설정/앱 설치/설치 후',
  component: InstallPanel,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'UI-002' },
};

export const Installed = { name: '설치됨', args: { status: 'installed', device: 'phone' } };
export const Update = { name: '새 버전 있음', args: { status: 'update', device: 'phone' } };
