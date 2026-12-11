// UI-002: 기기 그림 상자(BDeviceMark)와 칸 단위 진행 막대(BSegmentMeter) 계약 검증.
import { describe, expect, it } from 'vitest';
import { type Component, createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import BDeviceMark, { type DeviceTone } from './BDeviceMark.vue';
import BSegmentMeter from './BSegmentMeter.vue';

const render = (comp: Component, props: Record<string, unknown>) =>
  renderToString(createSSRApp({ render: () => h(comp, props) }));

const iconSizes = (html: string) =>
  [...html.matchAll(/<svg[^>]*width="(\d+)"[^>]*height="(\d+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('UI-002 BDeviceMark', () => {
  it('ui_002_device_mark_tone_classes: tone·size 클래스와 장식용 aria-hidden을 붙인다', async () => {
    for (const tone of ['todo', 'ready', 'done'] as const satisfies readonly DeviceTone[]) {
      const html = await render(BDeviceMark, { icons: ['monitor'], tone });
      expect(html).toMatch(new RegExp(`^<span[^>]*class="[^"]*\\bmark\\b[^"]*\\b${tone}\\b[^"]*\\blg\\b[^"]*"`));
      expect(html).toMatch(/^<span[^>]*aria-hidden="true"/);
    }
    const sm = await render(BDeviceMark, { icons: ['monitor'], tone: 'ready', size: 'sm' });
    const md = await render(BDeviceMark, { icons: ['monitor'], tone: 'ready', size: 'md' });
    expect(sm).toMatch(/^<span[^>]*class="[^"]*\bsm\b[^"]*"/);
    expect(md).toMatch(/^<span[^>]*class="[^"]*\bmd\b[^"]*"/);
  });

  it('ui_002_device_mark_icon_size: 아이콘 개수와 상자 크기에 따라 아이콘 크기를 맞춘다', async () => {
    const single = [
      ['lg', 28],
      ['md', 22],
      ['sm', 18],
    ] as const;
    for (const [size, px] of single) {
      const html = await render(BDeviceMark, { icons: ['monitor'], tone: 'todo', size });
      expect(iconSizes(html)).toEqual([[px, px]]);
    }

    const multi = [
      ['lg', 22],
      ['md', 18],
      ['sm', 14],
    ] as const;
    for (const [size, px] of multi) {
      const html = await render(BDeviceMark, { icons: ['phone', 'monitor'], tone: 'ready', size });
      expect(iconSizes(html)).toEqual([
        [px, px],
        [px, px],
      ]);
    }
  });

  it('ui_002_device_mark_badge_only_when_done: done일 때만 12px 체크 배지를 표시한다', async () => {
    const done = await render(BDeviceMark, { icons: ['monitor'], tone: 'done' });
    const ready = await render(BDeviceMark, { icons: ['monitor'], tone: 'ready' });
    const todo = await render(BDeviceMark, { icons: ['monitor'], tone: 'todo' });

    expect(done).toMatch(/<span[^>]*class="[^"]*\bbadge\b[^"]*"[^>]*><svg[^>]*width="12"[^>]*height="12"/);
    expect(ready).not.toContain('badge');
    expect(todo).not.toContain('badge');
  });
});

describe('UI-002 BSegmentMeter', () => {
  it('ui_002_segment_meter_count_and_clamp: total개 칸을 그리고 on 개수는 0..total로 고정한다', async () => {
    const normal = await render(BSegmentMeter, { done: 2, total: 4 });
    const segs = [...normal.matchAll(/<i([^>]*)>/g)].map((m) => m[1] ?? '');
    expect(segs).toHaveLength(4);
    expect(segs.map((a) => /\bon\b/.test(a))).toEqual([true, true, false, false]);

    const over = await render(BSegmentMeter, { done: 9, total: 4 });
    const overSegs = [...over.matchAll(/<i([^>]*)>/g)].map((m) => m[1] ?? '');
    expect(overSegs).toHaveLength(4);
    expect(overSegs.filter((a) => /\bon\b/.test(a))).toHaveLength(4);

    const under = await render(BSegmentMeter, { done: -2, total: 4 });
    const underSegs = [...under.matchAll(/<i([^>]*)>/g)].map((m) => m[1] ?? '');
    expect(underSegs).toHaveLength(4);
    expect(underSegs.filter((a) => /\bon\b/.test(a))).toHaveLength(0);

    const empty = await render(BSegmentMeter, { done: 1, total: 0 });
    expect([...empty.matchAll(/<i\b/g)]).toHaveLength(0);
  });

  it('ui_002_segment_meter_aria: label 유무에 따라 progressbar 또는 aria-hidden을 쓴다', async () => {
    const labeled = await render(BSegmentMeter, { done: 2, total: 4, label: '설치 진행' });
    expect(labeled).toMatch(/^<span[^>]*role="progressbar"/);
    expect(labeled).toMatch(/^<span[^>]*aria-label="설치 진행"/);
    expect(labeled).toMatch(/^<span[^>]*aria-valuemin="0"/);
    expect(labeled).toMatch(/^<span[^>]*aria-valuemax="4"/);
    expect(labeled).toMatch(/^<span[^>]*aria-valuenow="2"/);
    expect(labeled).not.toContain('aria-hidden');

    const bare = await render(BSegmentMeter, { done: 2, total: 4 });
    expect(bare).toMatch(/^<span[^>]*aria-hidden="true"/);
    expect(bare).not.toContain('role="progressbar"');
    expect(bare).not.toContain('aria-label');
    expect(bare).not.toContain('aria-valuemin');
    expect(bare).not.toContain('aria-valuemax');
    expect(bare).not.toContain('aria-valuenow');
  });
});
