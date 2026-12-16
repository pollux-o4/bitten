import { describe, expect, it } from 'vitest';
import {
  changedValues,
  defaultValues,
  homeLabels,
  imageRef,
  initialValues,
  optionLabel,
  parseOption,
  visibleCount,
} from './options';

describe('CUS-001 옵션 표시', () => {
  it('cus_001_이름은 입력 이름 + 노드 종류', () => {
    expect(optionLabel({ input: 'steps', type: 'KSampler' })).toBe('단계 수 · KSampler');
    expect(optionLabel({ input: 'shift', type: 'ModelSamplingAuraFlow' })).toBe('shift · ModelSamplingAuraFlow');
    expect(optionLabel({ input: 'editor_state 2 text', type: 'CreateBoundingBoxes' })).toBe(
      '박스 2 프롬프트 · CreateBoundingBoxes',
    );
  });
  it('cus_001_홈 이름표는 원시 키를 사람이 읽는 이름으로', () => {
    const o = (key: string, label: string) => ({ key, node: key, input: 'value', type: 'PrimitiveString', label });
    expect(
      homeLabels([o('a', 'positive_prompt'), o('b', 'negative_prompt'), o('c', 'Steps'), o('d', '내 이름')]),
    ).toEqual({
      a: '프롬프트',
      b: '부정 프롬프트',
      c: 'Steps',
      d: '내 이름',
    });
  });
  it('cus_001_5개까지는 다 펼치고 넘으면 4개만', () => {
    expect([3, 5, 6, 12].map(visibleCount)).toEqual([3, 5, 4, 4]);
  });
  it('cus_001_숫자 칸은 숫자만 값이 된다', () => {
    expect(parseOption('number', ' 2.5 ')).toBe(2.5);
    expect(parseOption('number', 'abc')).toBeUndefined();
    expect(parseOption('text', 'a')).toBe('a');
  });
});

describe('CUS-001 실행 값', () => {
  const opts = [
    {
      key: '1.image',
      node: '1',
      input: 'image',
      type: 'LoadImage',
      kind: 'image' as const,
      role: 'image' as const,
      value: 'a.png',
    },
    {
      key: '8.steps',
      node: '8',
      input: 'steps',
      type: 'KSampler',
      kind: 'number' as const,
      role: 'sampling' as const,
      value: 8,
    },
  ];
  it('cus_001_초기값은 원본 ← 고정값, 노출 키만', () => {
    expect(initialValues(opts, ['8.steps'], { '8.steps': 4 })).toEqual({ '8.steps': 4 });
    expect(initialValues(opts)).toEqual({ '1.image': 'a.png', '8.steps': 8 });
  });
  it('cus_001_바뀐 값만 저장한다', () => {
    expect(changedValues({ '1.image': 'a.png', '8.steps': 9 }, opts)).toEqual({ '8.steps': 9 });
  });
});

describe('WF-003 기본값', () => {
  it('wf_003_기본값으로_저장할_값은_바뀐_값에서_이미지_칸을_뺀다', () => {
    const opts = [
      { key: '1.image', kind: 'image' as const },
      { key: '8.steps', kind: 'number' as const },
    ];
    expect(defaultValues({ '1.image': 'a.png', '8.steps': 9 }, opts)).toEqual({ '8.steps': 9 });
  });
});

describe('EDIT-002 이미지 칸 값', () => {
  it('edit_002_image_ref_null: 엔진에서 비운 칸(null)도 화면을 멈추지 않고 빈 값으로 읽는다', () => {
    expect(imageRef(null)).toEqual({});
    expect(imageRef(undefined)).toEqual({});
  });
  it('edit_002_image_ref_kinds: 내 그림·업로드는 파일, 엔진 input·문자열은 이름', () => {
    expect(imageRef({ asset: 'a1' })).toEqual({ file: 'a1', hint: undefined });
    expect(imageRef({ upload: 'u1' })).toEqual({ file: 'u1', hint: undefined });
    expect(imageRef({ engineInput: 'cat.png' })).toEqual({ file: undefined, hint: 'cat.png' });
    expect(imageRef('cat.png')).toEqual({ hint: 'cat.png' });
  });
});
