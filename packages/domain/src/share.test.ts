import { describe, expect, it } from 'vitest';
import { memberName, memberValues } from './share.ts';

const published = { exposed: ['6.text', '3.seed'], values: { '3.steps': 20 } };

describe('SHARE-001 참여자 요청은 공개된 바꿀 값만', () => {
  it('share_001_only_exposed: 공개 키만 통과하고 제공자 고정값이 함께 실린다', () => {
    expect(memberValues(published, { '6.text': '고양이' })).toEqual({ ok: { '3.steps': 20, '6.text': '고양이' } });
  });
  it('share_001_reject_hidden: 공개하지 않은 키는 하나라도 있으면 통째로 거절한다', () => {
    expect(memberValues(published, { '6.text': 'a', '4.ckpt_name': 'x.safetensors' })).toEqual({
      rejected: ['4.ckpt_name'],
    });
  });
  it('share_001_fixed_wins: 제공자 고정값 키는 공개 키가 아니면 덮어쓸 수 없다', () => {
    expect(memberValues(published, { '3.steps': 150 })).toEqual({ rejected: ['3.steps'] });
  });
});

describe('SHARE-001 참여는 이름만 입력', () => {
  it('share_001_name_trimmed: 앞뒤 공백을 떼고 받는다', () => {
    expect(memberName('  민지 ')).toEqual({ ok: '민지' });
  });
  it('share_001_name_bounds: 빈 이름과 20자 초과는 거절한다', () => {
    expect(memberName('   ')).toEqual({ rejected: 'empty' });
    expect(memberName('가'.repeat(21))).toEqual({ rejected: 'long' });
    expect(memberName('😀'.repeat(20))).toEqual({ ok: '😀'.repeat(20) });
  });
});
