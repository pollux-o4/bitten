import { describe, expect, it } from 'vitest';
import { judge, type Rule } from './rule.ts';

const rule = (defaultCap?: number): Rule => ({
  name: 'r',
  spec: 'TEST-001',
  measure: () => ({}),
  ...(defaultCap === undefined ? {} : { defaultCap }),
});

describe('test_001 래칫 판정', () => {
  it('test_001_ratchet: 상한 초과·낮출 수 있는 상한은 실패, 같으면 통과', () => {
    expect(judge(rule(), { a: 2 }, { counts: { a: 2 } }).failures).toEqual([]);
    expect(judge(rule(), { a: 2 }, { counts: { a: 3 } }).failures).toHaveLength(1);
    expect(judge(rule(), { a: 2 }, { counts: { a: 1 } }).failures[0]).toContain('낮출 수 있다');
    expect(judge(rule(), {}, { counts: { a: 1 } }).failures).toHaveLength(1); // 새 위반은 기본 상한 0
  });

  it('test_001_ratchet_update: 기본 상한 이하는 기록하지 않고, 초과분은 기존 상한으로 자름', () => {
    expect(judge(rule(300), {}, { counts: { f: 280 } }).lowered).toEqual({});
    expect(judge(rule(300), { f: 320 }, { counts: { f: 310 } }).lowered).toEqual({ f: 310 });
    expect(judge(rule(300), { f: 320 }, { counts: { f: 330 } }).lowered).toEqual({ f: 320 });
  });

  it('test_001_ratchet_baseline: 상한이 없는 키는 baseline일 때만 현재 값을 그대로 기록, 있는 키는 올리지 않음', () => {
    expect(judge(rule(16), {}, { counts: { f: 40 } }).lowered).toEqual({ f: 16 });
    expect(judge(rule(16), {}, { counts: { f: 40 } }, { baseline: true }).lowered).toEqual({ f: 40 });
    expect(judge(rule(16), { f: 30 }, { counts: { f: 40 } }, { baseline: true }).lowered).toEqual({ f: 30 });
  });

  it('test_001_ratchet_warn: 경고는 실패로 세지 않고 따로 돌려준다', () => {
    const out = judge(rule(16), {}, { counts: {}, warnings: ['f: 9 > 8'] });
    expect(out.failures).toEqual([]);
    expect(out.warnings).toEqual(['[r·TEST-001] f: 9 > 8']);
  });
});

describe('glossary 피할 말 파싱', () => {
  it('glossary_keywords_excluded: 찾기 관련어 줄은 세지 않고 화면 문구는 센다', async () => {
    const { countedCopy } = await import('./rules/glossary.ts');
    const copy = "  'settings.keywords.engine': 'GPU, 서버',\n  'home.connect.note': '서버 연결',";
    expect(countedCopy(copy).split('서버').length - 1).toBe(1);
  });
  it('glossary_avoid_terms: 표 마지막 열만 쉼표로 나눠 모으고 머리줄·구분줄은 뺀다', async () => {
    const { avoidTerms } = await import('./rules/glossary.ts');
    const md = '| 용어 | 뜻 | 피할 말 |\n| --- | --- | --- |\n| 엔진 | 서버 하나 | 서버, 백엔드 |\n본문';
    expect(avoidTerms(md)).toEqual(['서버', '백엔드']);
  });
});

describe('test_001 설명 주석', () => {
  it('test_001_comments: 설명만 세고 도구 지시·ID만 있는 참조·문자열 속 //는 세지 않는다', async () => {
    const { explanatoryComments } = await import('./rules/basic.ts');
    const src = [
      '// 이유를 적은 설명',
      '/** 문서 주석 */',
      'const a = 1; // 끝 설명',
      '// GAL-001',
      '// biome-ignore lint/x: y',
      "const url = 'https://x.y';",
    ].join('\n');
    expect(explanatoryComments(src)).toBe(3);
  });
});

describe('test_003 부채 자리', () => {
  it('test_003_ratchet_points_files: 상한을 넘으면 센 자리를 많은 순으로 붙인다', () => {
    const [msg] = judge(rule(), { a: 1 }, { counts: { a: 3 }, where: { a: ['x.ts', 'y.ts', 'y.ts'] } }).failures;
    expect(msg).toContain('a: 3 > 상한 1 — y.ts×2, x.ts×1');
  });
});
