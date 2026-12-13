import App from '../App.vue';
import { scenario } from './scenario';

// 검수용(App): 실제 설정 화면(UI-002)을 가짜 host 위에서 띄운다.
export default {
  title: 'App/설정/화면/기본',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'UI-002' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Normal = { name: '기본', loaders: [scenario('idle', 'settings')] };
export const DiskFull = { name: '공간 부족', loaders: [scenario('disk-full', 'settings')] };
export const Offline = { name: '연결 끊김', loaders: [scenario('offline', 'settings')] };
const FIRST = '01-first-image';
// HELP-001: 설정 › 도움말 목록과 본문(docs/tutorials 그대로).
export const Help = { name: '도움말', loaders: [scenario('idle', 'help')] };
export const HelpDoc = { name: '도움말 본문', loaders: [scenario('idle', 'help', FIRST)] };
