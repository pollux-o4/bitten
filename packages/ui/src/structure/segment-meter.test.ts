// UI-002 칸 진행 막대의 계약: 칸 수·채움 고정(0..total)·읽기 프로그램 노출. 그림 크기·색은 스토리(Visual)가 맡는다.
import { describe, expect, it } from 'vitest';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import BSegmentMeter from './BSegmentMeter.vue';

const render = (props: { done: number; total: number; label?: string }) =>
  renderToString(createSSRApp({ render: () => h(BSegmentMeter, props) }));
const on = (html: string) => [...html.matchAll(/<i([^>]*)>/g)].map((m) => /\bon\b/.test(m[1] ?? ''));

describe('UI-002 BSegmentMeter', () => {
  it.each([
    [2, [true, true, false, false]],
    [9, [true, true, true, true]],
  ])('ui_002_segment_meter_clamp: done %i', async (done, want) => {
    expect(on(await render({ done, total: 4 }))).toEqual(want);
  });

  it('ui_002_segment_meter_aria: 글이 있으면 progressbar, 없으면 장식', async () => {
    expect(await render({ done: 2, total: 4, label: '진행' })).toMatch(
      /role="progressbar"[^>]*aria-valuenow="2"|aria-valuenow="2"[^>]*role="progressbar"/,
    );
    expect(await render({ done: 2, total: 4 })).toMatch(/^<span[^>]*aria-hidden="true"/);
  });
});
