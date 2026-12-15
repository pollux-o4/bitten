import App from '../App.vue';
import { scenario } from './scenario';

// HELP-001: 설정 › 도움말 목록과 본문(docs/tutorials 그대로).
export default {
  title: 'App/방장/설정/일반/도움말',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'HELP-001' },
  render: () => ({ components: { App }, template: '<App />' }),
};
const FIRST = '01-first-image';
export const Help = { name: '목록', loaders: [scenario('idle', 'help')] };
export const HelpDoc = { name: '본문', loaders: [scenario('idle', 'help', FIRST)] };
