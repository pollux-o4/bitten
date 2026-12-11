import { describe, expect, it } from 'vitest';
import { foldHeight } from './fold';

// 줄 20px, 위아래 안쪽 여백 합 28px, 최소 2줄, 접힘 8줄(188px), 화면 1000px(펼침 상한 600px)
const box = { line: 20, pad: 28, rows: 2, shut: 8, viewport: 1000 };

describe('foldHeight', () => {
  it('짧은 글은 최소 rows줄, 8줄 안쪽은 글 높이 그대로, 넘침 없음', () => {
    expect(foldHeight({ ...box, full: 30, open: false })).toEqual({ height: 68, over: false });
    expect(foldHeight({ ...box, full: 128, open: false })).toEqual({ height: 128, over: false });
  });
  it('8줄을 넘으면 접힘은 8줄에서 멈추고 넘침, 펼침은 글 높이까지', () => {
    expect(foldHeight({ ...box, full: 400, open: false })).toEqual({ height: 188, over: true });
    expect(foldHeight({ ...box, full: 400, open: true })).toEqual({ height: 400, over: true });
  });
  it('펼침도 화면 60%가 상한', () => {
    expect(foldHeight({ ...box, full: 5000, open: true })).toEqual({ height: 600, over: true });
  });
});
