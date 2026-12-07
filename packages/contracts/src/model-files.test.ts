import { describe, expect, it } from 'vitest';
import { MODEL_FILE_ORDER, splitModelName, tally } from './model-files.ts';

const f = (name: string, bytes?: number) => ({
  kind: 'loras',
  name,
  ...(bytes === undefined ? {} : { bytes }),
  engines: ['e'],
});

describe('HOST-003 모델 파일 질의 핵심', () => {
  it('host_003_split: / 와 \\ 둘 다 구분자, 최상위는 "."', () => {
    expect(splitModelName('a\\b/c.pt')).toEqual({ top: 'a', dir: 'a\\b', base: 'c.pt' });
    expect(splitModelName('c.pt')).toEqual({ top: '.', dir: '', base: 'c.pt' });
  });
  it('host_003_tally: 키별 수·바이트·모르는 크기', () => {
    expect(tally([f('a', 2), f('b'), f('c', 3)], () => 'k').get('k')).toEqual({ files: 3, bytes: 5, unknown: 1 });
  });
  it('host_003_order: name은 파일 이름 자연 순, size는 모르는 크기를 뒤로', () => {
    expect([f('x/v10'), f('v2')].sort(MODEL_FILE_ORDER.name).map((m) => m.name)).toEqual(['v2', 'x/v10']);
    expect([f('a'), f('b', 1)].sort(MODEL_FILE_ORDER.size).map((m) => m.name)).toEqual(['b', 'a']);
  });
});
