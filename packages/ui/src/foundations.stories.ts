import type { Meta, StoryObj } from '@storybook/vue3-vite';

// 토큰과 레이어 경계를 한 화면에 보여 준다. 툴바에서 light/dark를 바꿔 같은 토큰의 두 값을 확인한다.
const meta: Meta = { title: 'Foundations/Tokens' };
export default meta;
const sw = (v: string) =>
  `<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="width:44px;height:44px;border-radius:12px;background:var(${v});border:1px solid var(--tile-edge);box-shadow:var(--tile-shadow)"></span><code>${v}</code></div>`;
export const Semantic: StoryObj = {
  render: () => ({
    template: `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))">${['--canvas', '--tile', '--ink', '--ink-muted', '--tint', '--success', '--danger', '--neu-well', '--glass-fill'].map(sw).join('')}</div>`,
  }),
};
export const Layers: StoryObj = {
  render: () => ({
    template: `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">
      <div style="background:var(--tile);border:1px solid var(--tile-edge);box-shadow:var(--tile-shadow);border-radius:var(--r-tile);padding:16px"><b>Structure · 벤토</b><p style="color:var(--ink-muted)">정보를 담고 배치. 크기 = 중요도.</p></div>
      <div style="display:grid;place-items:center"><button style="min-height:44px;padding:0 20px;border-radius:16px;border:1px solid var(--neu-edge);background:var(--neu-control);box-shadow:var(--neu-raised-sm);color:var(--ink)">Control · 뉴모피즘</button></div>
      <div style="position:relative;border-radius:var(--r-tile);overflow:hidden;min-height:120px;background:conic-gradient(#3a86ff,#f4a261,#3a86ff)"><div style="position:absolute;inset:auto 10px 10px;padding:10px;border-radius:16px;background:var(--glass-fill);border:1px solid var(--glass-edge);backdrop-filter:var(--glass-blur);color:var(--ink)">Surface · 글래스</div></div></div>`,
  }),
};
