import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import { BGlassBar, BMark, BSideBar, type NavItem } from '../index';

/** 주요 화면 이동: 좁은 화면은 아래 유리 탭 바, 넓은 화면은 왼쪽 사이드바. */
const meta: Meta = { title: 'Components/Surface/Glass/Nav' };
export default meta;
const ITEMS: NavItem[] = [
  { id: 'home', label: '홈', icon: 'home' },
  { id: 'gallery', label: '갤러리', icon: 'photos' },
  { id: 'workflow', label: '워크플로', icon: 'workflow' },
  { id: 'settings', label: '설정', icon: 'settings' },
];
const bg =
  'position:relative;width:min(360px,100%);height:420px;border-radius:32px;overflow:hidden;background:radial-gradient(circle at 30% 30%,#f4a261,transparent 70%),conic-gradient(from 40deg,#3a86ff,#f4a261,#3a86ff)';
export const TabBar: StoryObj = {
  render: () => ({
    components: { BGlassBar },
    setup: () => ({
      cur: ref('home'),
      items: ITEMS,
    }),
    template: `<div style="${bg}"><BGlassBar :items="items" :current="cur" @select="cur=$event" style="position:absolute;left:16px;right:16px;bottom:20px" /></div>`,
  }),
};
export const SideBar: StoryObj = {
  render: () => ({
    components: { BSideBar },
    setup: () => ({
      cur: ref('home'),
      collapsed: ref(false),
      items: ITEMS,
    }),
    template: `<div :style="{ position: 'relative', height: '420px', transform: 'translateZ(0)', }" :data-nav="collapsed ? 'rail' : 'side'"><BSideBar v-model:collapsed="collapsed" :items="items" :current="cur" toggle-label="사이드바 접기·펼치기" @select="cur=$event" /></div>`,
  }),
};
// 브랜드 마크: 글자색을 따른다(기본 강조색). 사이드바 머리·들어가기 화면이 쓴다.
export const Mark: StoryObj = {
  render: () => ({
    components: { BMark },
    template: `<div style="display:flex;gap:20px;align-items:center;padding:12px"><BMark :size="22" /><BMark :size="52" /><span style="display:flex;gap:9px;align-items:center;font-weight:700"><BMark :size="22" />bitten</span></div>`,
  }),
};
