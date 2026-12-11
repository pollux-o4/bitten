import { chatBlocks as blocks, chatSpans as spans } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { applyEvent, history, parseSse, type Turn } from './assist';

describe('assist_001_web', () => {
  it('assist_001_sse_split_chunks: 반쪽 줄은 남겨 두었다가 이어서 해석한다', () => {
    const a = parseSse('data: {"type":"delta","text":"안"}\n\ndata: {"type":"del');
    expect(a.events).toEqual([{ type: 'delta', text: '안' }]);
    const b = parseSse(`${a.rest}ta","text":"녕"}\n\ndata: {"type":"done"}\n\n`);
    expect(b.events).toEqual([{ type: 'delta', text: '녕' }, { type: 'done' }]);
    expect(b.rest).toBe('');
  });

  it('assist_001_sse_ignores_junk: 깨진 줄·모르는 이벤트는 버린다', () => {
    expect(parseSse('data: {oops\n\ndata: {"type":"x"}\n\n: ping\n\n').events).toEqual([]);
  });

  it('assist_001_apply_events: 답과 생각을 따로 모으고 끝·실패를 알린다', () => {
    const turn: Turn = { id: 1, role: 'assistant', content: '' };
    expect(applyEvent(turn, { type: 'thinking', text: '음' })).toBe(false);
    expect(applyEvent(turn, { type: 'delta', text: '네' })).toBe(false);
    expect(turn).toMatchObject({ content: '네', thinking: '음' });
    expect(applyEvent(turn, { type: 'error', code: 'assist.failed' })).toBe(true);
    expect(turn.error).toBeTruthy();
  });

  it('assist_001_history_excludes_failures: 실패·빈 답과 생각은 다음 요청에 넣지 않는다', () => {
    const turns: Turn[] = [
      { id: 1, role: 'user', content: '가' },
      { id: 2, role: 'assistant', content: '나', thinking: '비밀' },
      { id: 3, role: 'assistant', content: '', error: 'x' },
    ];
    expect(history(turns)).toEqual([
      { role: 'user', content: '가' },
      { role: 'assistant', content: '나' },
    ]);
  });

  it('assist_001_text_blocks: 문단·목록·코드·굵게를 나누고 덜 온 코드 블록은 열린 채 둔다', () => {
    const out = blocks('# 제목\n첫 줄\n이어짐\n\n- 하나\n- **둘**\n\n```text\nsunset, sea');
    expect(out.map((b) => b.kind)).toEqual(['h', 'p', 'list', 'code']);
    expect(out[3]).toEqual({ kind: 'code', lang: 'text', text: 'sunset, sea', open: true });
    expect(spans('a `b` **c**')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'code', text: 'b' },
      { kind: 'text', text: ' ' },
      { kind: 'bold', text: 'c' },
    ]);
  });
});
