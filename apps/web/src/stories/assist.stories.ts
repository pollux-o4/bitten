import App from '../App.vue';
import { useAssist } from '../lib/assist';
import AssistDock from '../views/AssistDock.vue';
import { scenario } from './scenario';

// 검수용(App): AI 도우미(ASSIST-001)를 켠 상태로 앱 위에 띄운다. 가짜 host가 답 하나를 돌려준다.
export default {
  title: 'App/설정/도우미',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'ASSIST-001' },
  render: () => ({ components: { App }, template: '<App />' }),
};
const reset = () => {
  const { state } = useAssist();
  state.turns = [];
  state.open = false;
};
export const Closed = { name: '닫힘(떠 있는 단추)', loaders: [async () => (reset(), scenario('assist', 'home')())] };
export const Open = {
  name: '열림 · 첫 화면',
  loaders: [async () => (reset(), scenario('assist', 'home')())],
  play: () => {
    useAssist().state.open = true;
  },
};
export const Answered = {
  name: '열림 · 답 받음',
  loaders: [async () => (reset(), scenario('assist', 'home')())],
  play: async () => {
    const a = useAssist();
    a.state.open = true;
    await a.load();
    await a.ask('노을 진 바닷가 풍경 프롬프트 써 줘');
  },
};
export const Settings = { name: '설정 · 켜짐', loaders: [async () => (reset(), scenario('assist', 'settings')())] };
// 도우미만 따로: 셸 없이 떠 있는 단추와 패널.
export const DockOnly = {
  name: '도우미만',
  loaders: [async () => (reset(), scenario('assist', 'home')())],
  render: () => ({ components: { AssistDock }, template: '<AssistDock />' }),
};
