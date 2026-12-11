import App from '../App.vue';
import { saveHosts, setActiveHostId } from '../lib/hosts';
import { scenario } from './scenario';

// 검수용(App): 실제 설정 화면(UI-002)을 가짜 host 위에서 띄운다.
export default {
  title: 'App/설정/화면',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Normal = { name: '기본', loaders: [scenario('idle', 'settings')] };
export const MultiHost = {
  name: '다중 서버·엔진',
  loaders: [
    async () => {
      saveHosts([{ id: 'home', name: '집 GPU PC', url: 'https://home-gpu.ts.net' }]);
      setActiveHostId('default');
      await scenario('idle', 'settings')();
    },
  ],
};
export const DiskFull = { name: '공간 부족', loaders: [scenario('disk-full', 'settings')] };
export const Offline = { name: '연결 끊김', loaders: [scenario('offline', 'settings')] };
