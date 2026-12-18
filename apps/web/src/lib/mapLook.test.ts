import { describe, expect, it } from 'vitest';
import { mapDetail, nodeAccess, steady, wrapLines } from './mapLook';

describe('mapLook', () => {
  it('wf_002_긴_글은_한글을_넓게_세어_칸_폭_안에서_띄어쓰기로_줄바꿈', () => {
    const lines = wrapLines('가나다 라마 바사아자', 5);
    expect(lines).toEqual(['가나다', '라마', '바사아자']);
    expect(wrapLines('abcdefghij', 3)).toEqual(['abcde', 'fghij']);
    expect(wrapLines('a\n\nb', 10)).toEqual(['a', '', 'b']);
  });
  it('wf_002_가까이서는_위젯_줄_중간은_제목만_멀리서는_윤곽', () => {
    const at = (percent: number) => mapDetail(100 / percent);
    expect(at(100)).toMatchObject({ rows: true, far: false, title: 15 });
    expect(at(50)).toMatchObject({ rows: false, far: false, title: 24 });
    expect(at(20)).toMatchObject({ rows: false, far: true });
  });
  it('wf_002_확대_단계가_같으면_다시_그릴_값이_바뀌지_않는다', () => {
    const a = mapDetail(0.8);
    expect(steady(a, mapDetail(1.1))).toBe(a);
    expect(steady(a, mapDetail(2))).not.toBe(a);
  });
  it('wf_002_값이_있거나_들어갈_수_있거나_편집_중이면_누를_수_있다', () => {
    const ctx = { editable: new Set(['v']), enterable: { s: 1 }, editing: false };
    expect(nodeAccess('v', ctx)).toEqual({ value: true, enter: false, pick: true });
    expect(nodeAccess('s', ctx)).toEqual({ value: false, enter: true, pick: true });
    expect(nodeAccess('x', ctx).pick).toBe(false);
  });
});
