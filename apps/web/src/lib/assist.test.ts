import { type ChatTurn, chatBlocks } from '@bitten/ui';
import { describe, expect, it } from 'vitest';
import { applyEvent, history, type Turn } from './assist';

describe('assist_001_web', () => {
  it('assist_001_turns: 답·생각을 따로 모으고, 다음 요청엔 실패·생각을 넣지 않는다', () => {
    const answer: ChatTurn = { id: 2, role: 'assistant', content: '' };
    expect(
      [{ type: 'thinking', text: '음' } as const, { type: 'delta', text: '네' } as const].map((e) =>
        applyEvent(answer, e),
      ),
    ).toEqual([false, false]);
    expect(applyEvent(answer, { type: 'done' })).toBe(true);
    const failed: ChatTurn = { id: 3, role: 'assistant', content: '' };
    expect(applyEvent(failed, { type: 'error', code: 'assist.failed' })).toBe(true);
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

  it('assist_002_image_budget: 사진은 최근 것부터 합계 4장까지만 다시 보내고, 사진만 있는 말도 보낸다', () => {
    const shot = (id: string) => ({ kind: 'asset', id }) as const;
    const turns: Turn[] = [
      { id: 1, role: 'user', content: '', attached: [shot('a'), shot('b'), shot('c')] },
      { id: 2, role: 'assistant', content: '네' },
      { id: 3, role: 'user', content: '이건?', attached: [shot('d'), shot('e')] },
    ];
    const sent = history(turns);
    expect(sent.map((m) => m.images?.map((i) => (i.kind === 'asset' ? i.id : '')))).toEqual([
      ['b', 'c'],
      undefined,
      ['d', 'e'],
    ]);
    expect(sent[0]?.content).toBe('');
  });
});
