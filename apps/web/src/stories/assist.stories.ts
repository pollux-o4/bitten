import App from '../App.vue';
import { useOwnerAssist as useAssist } from '../lib/assist-owner';
import AssistDock from '../views/AssistDock.vue';
import { scenario } from './scenario';

// 검수용(App): AI 도우미(ASSIST-001)를 켠 상태로 앱 위에 띄운다. 가짜 host가 답 하나를 돌려준다.
export default {
  title: 'App/방장/설정/도우미',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'ASSIST-001' },
  render: () => ({ components: { App }, template: '<App />' }),
};
const reset = () => {
  const { state } = useAssist();
  state.turns = [];
  state.open = false;
};
/** 대화를 비우고 도우미 켜짐 시나리오로. */
const fresh = (view: 'home' | 'settings' = 'home', item = '') => {
  reset();
  return scenario('assist', view, item)();
};
export const Closed = { name: '닫힘(떠 있는 단추)', loaders: [() => fresh()] };
export const Open = {
  name: '열림 · 첫 화면',
  loaders: [() => fresh()],
  play: () => {
    useAssist().state.open = true;
  },
};
export const Answered = {
  name: '열림 · 답 받음',
  loaders: [() => fresh()],
  play: async () => {
    const a = useAssist();
    a.state.open = true;
    await a.load();
    await a.ask('노을 진 바닷가 풍경 프롬프트 써 줘');
  },
};
export const Settings = { name: '설정 · 켜짐', loaders: [() => fresh('settings', 'assist')] };
// 도우미만 따로: 셸 없이 떠 있는 단추와 패널.
export const DockOnly = {
  name: '도우미만',
  loaders: [() => fresh()],
  render: () => ({ components: { AssistDock }, template: '<AssistDock />' }),
};
