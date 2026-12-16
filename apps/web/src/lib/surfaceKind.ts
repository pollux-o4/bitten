// WF-004 · ADR-0033: 비춘 요소를 bitten 조작 종류 하나로 정한다(표 하나, 확장별 분기 없음).
import type { SurfaceNodeDto } from '@bitten/contracts';

export type SurfaceKind = 'button' | 'check' | 'field' | 'textarea' | 'select' | 'img' | 'box' | 'skip';

const INPUT: Readonly<Record<string, SurfaceKind>> = {
  checkbox: 'check',
  radio: 'check',
  button: 'button',
  submit: 'button',
  reset: 'button',
  hidden: 'skip',
  file: 'skip',
};
const TAG: Readonly<Record<string, SurfaceKind>> = {
  textarea: 'textarea',
  select: 'select',
  button: 'button',
  a: 'button',
  summary: 'button',
};

export function surfaceKind({ tag, attrs }: Pick<SurfaceNodeDto, 'tag' | 'attrs'>): SurfaceKind {
  if (tag === 'input') return INPUT[String(attrs?.type ?? 'text')] ?? 'field';
  if (tag === 'img') return typeof attrs?.src === 'string' ? 'img' : 'skip';
  return TAG[tag] ?? 'box';
}

const BOX = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'pre',
  'code',
  'strong',
  'em',
  'small',
  'label',
  'legend',
]);
const STRUCT = new Set(['ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'fieldset', 'span']);
/** 묶음 요소로 그릴 태그. 모르는 태그는 div. */
export const boxTag = (tag: string) => (BOX.has(tag) || STRUCT.has(tag) ? tag : 'div');

/** 요소 안 글 전체(단추 이름·제목). */
export const wordsOf = (n: Pick<SurfaceNodeDto, 'kids'>): string =>
  (n.kids ?? [])
    .map((k) => (typeof k === 'string' ? k : wordsOf(k)))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
