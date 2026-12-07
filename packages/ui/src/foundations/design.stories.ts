import type { Meta, StoryObj } from '@storybook/vue3-vite';
import source from './DESIGN.md?raw';
import { demos } from './design-demos';
import { isDemoId, sections } from './design-doc';

// 디자인 규칙의 유일한 원본 = 같은 폴더의 DESIGN.md. 이 스토리는 그 문서를 렌더하고 절마다 실제 컴포넌트 시연만 붙인다.
// 여기에 규칙 문장을 쓰지 않는다(시연 라벨은 컴포넌트·토큰 이름만).
const meta: Meta = { title: 'Foundations/DESIGN.md' };
export default meta;

const css = `<style>
.dm{max-width:1040px;margin:0 auto;color:var(--ink);line-height:1.65;font-size:15px}
.dm h1{font-size:30px;margin:8px 0 12px}
.dm h2{font-size:20px;margin:36px 0 10px;padding-top:16px;border-top:1px solid var(--tile-edge)}
.dm code{font-size:.88em;padding:1px 6px;border-radius:6px;background:var(--tile);border:1px solid var(--tile-edge)}
.dm table{width:100%;border-collapse:collapse;margin:12px 0;font-size:14px}
.dm th,.dm td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--tile-edge)}
.dm th{color:var(--ink-muted);font-weight:600}
.dm .fm{margin:0 0 8px;padding:12px;border-radius:12px;background:var(--tile);border:1px solid var(--tile-edge);color:var(--ink-muted);font-size:13px;white-space:pre-wrap}
.dm .demo{margin:16px 0 8px;padding:16px;border-radius:20px;border:1px dashed var(--tile-edge)}
.dm .demo-label{display:block;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--tint-ink);margin-bottom:10px}
.dm .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.dm .card{background:var(--tile);border:1px solid var(--tile-edge);border-radius:16px;padding:14px}
.dm .stage{min-height:140px;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap}
.dm .card ul{list-style:none;margin:8px 0 0;padding:0}
.dm .card li{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0;font-size:13px;border-bottom:1px solid var(--tile-edge)}
.dm .swatch{width:28px;height:20px;border:2px solid var(--tint)}
.dm .bar{height:8px;background:var(--tint);border-radius:4px}
.dm .ratio{display:flex;height:48px;border-radius:14px;overflow:hidden;border:1px solid var(--tile-edge);margin-bottom:12px}
.dm .ratio div{display:flex;align-items:flex-end;padding:6px 10px;font-size:12px;font-weight:700}
.dm .tones{display:flex;flex-wrap:wrap;gap:16px;font-size:14px}
.dm .dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px}
</style>`;

export const Document: StoryObj = {
  render: () => ({
    // 문서 HTML은 저장소 파일에서 만든 것이라 외부 입력이 아니다. Vue 템플릿은 <style>을 버리므로 v-html로 넣는다.
    setup: () => ({
      css,
      parts: sections(source).map((s) => ({ ...s, demo: isDemoId(s.id) ? demos[s.id] : undefined })),
    }),
    template: `<article class="dm"><div v-html="css" />
  <template v-for="s in parts" :key="s.heading"><div v-html="s.html" /><component :is="s.demo" v-if="s.demo" /></template>
</article>`,
  }),
};
