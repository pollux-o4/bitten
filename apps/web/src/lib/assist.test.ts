import { chatBlocks } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { admit, applyEvent, history, type Shot, type Turn } from './assist';

const asset = (id: string): Shot => ({ src: id, ref: { kind: 'asset', id } });

describe('assist_001_web', () => {
  it('assist_001_turns: 답·생각을 따로 모으고 오류는 공통 문구로, 다음 요청엔 실패·생각을 넣지 않는다', () => {
    const answer: Turn = { id: 2, role: 'assistant', content: '' };
    const ends = [
      { type: 'thinking', text: '음' } as const,
      { type: 'delta', text: '네' } as const,
      { type: 'done' } as const,
    ];
    expect(ends.map((e) => applyEvent(answer, e))).toEqual([false, false, true]);
    const failed: Turn = { id: 3, role: 'assistant', content: '' };
    expect(applyEvent(failed, { type: 'error', code: 'assist.unreachable' })).toBe(true);
    expect(failed.error).toBe('LLM 서버에 닿지 않음 · 주소와 서버 실행 확인');
    expect(history([{ id: 1, role: 'user', content: '가' }, answer, failed])).toEqual([
      { role: 'user', content: '가' },
      { role: 'assistant', content: '네' },
    ]);
  });

  it('assist_001_reply_blocks: 답 글을 문단·목록·코드로 나누고, 덜 온 코드 블록은 열린 채 둔다', () => {
    expect(
      chatBlocks('# 제목\n첫 **줄**\n\n- 하나\n\n```\nsea').map((b) => [b.kind, 'open' in b ? b.open : '']),
    ).toEqual([
      ['h', ''],
      ['p', ''],
      ['list', ''],
      ['code', true],
    ]);
  });
});

describe('assist_002_web', () => {
  it('assist_002_image_budget: 사진은 최근 것부터 합계 4장까지만 다시 보내고, 사진만 있는 말도 보낸다', () => {
    const turns: Turn[] = [
      { id: 1, role: 'user', content: '', attached: ['a', 'b', 'c'].map(asset) },
      { id: 2, role: 'assistant', content: '네' },
      { id: 3, role: 'user', content: '이건?', attached: ['d', 'e'].map(asset) },
    ];
    const sent = history(turns);
    expect(sent.map((m) => m.images?.map((i) => (i.kind === 'asset' ? i.id : '')))).toEqual([
      ['b', 'c'],
      undefined,
      ['d', 'e'],
    ]);
    expect(sent[0]?.content).toBe('');
  });

  it('assist_002_admit: 붙일 사진은 같은 것을 거르고 4장에서 자르며, 넘침·읽기 실패를 알린다', () => {
    const tray = ['a', 'b', 'c'].map(asset);
    expect(admit(tray, [asset('a'), asset('d'), asset('e')])).toEqual({
      add: [asset('d')],
      notice: 'assist.image.limit',
    });
    expect(admit([], [asset('a')], { failed: 1 })).toEqual({ add: [asset('a')], notice: 'assist.error.image' });
    expect(admit([], [asset('a')])).toEqual({ add: [asset('a')], notice: undefined });
  });
});
