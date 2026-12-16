import { markShape as m } from '../tokens/tokens.ts';

/**
 * UI-010 브랜드 마크 SVG의 유일한 그리기(Builder). 파비콘·BMark·기다림 그림(BLoader)이 이것만 부른다.
 * 덧붙임(Decorator): bites = 마스크에 더할 입 · extra = 마크 위에 더할 조각 · crumbClass = 첫 부스러기 이름.
 * 고정 그림(사용자 글자 없음)이라 문자열로 둔다.
 */
export interface MarkSvgOptions {
  readonly id: string;
  readonly fill?: string;
  readonly attrs?: string;
  readonly head?: string;
  readonly pad?: number;
  readonly bites?: string;
  readonly extra?: string;
  readonly crumbClass?: string;
}

export function markSvg(o: MarkSvgOptions): string {
  const { id, fill = 'currentColor', attrs = '', head = '', pad = 0, bites = '', extra = '' } = o;
  const v = m.view;
  const box = pad
    ? ` maskUnits="userSpaceOnUse" x="${-pad}" y="${-pad}" width="${v + 2 * pad}" height="${v + 2 * pad}"`
    : '';
  const area = pad
    ? `x="${-pad}" y="${-pad}" width="${v + 2 * pad}" height="${v + 2 * pad}"`
    : `width="${v}" height="${v}"`;
  const c = m.crumb;
  const cls = o.crumbClass ? ` class="${o.crumbClass}"` : '';
  return [
    `<svg${attrs ? ` ${attrs}` : ''} viewBox="0 0 ${v} ${v}">${head}`,
    `<mask id="${id}"${box}><rect ${area} fill="#fff"/><circle cx="${m.bite.cx}" cy="${m.bite.cy}" r="${m.bite.r}"/>${bites}</mask>`,
    `<circle class="mark-body" cx="${m.body.cx}" cy="${m.body.cy}" r="${m.body.r}" fill="${fill}" mask="url(#${id})"/>`,
    `<rect${cls} x="${c.x}" y="${c.y}" width="${c.size}" height="${c.size}" rx="${c.rx}" fill="${fill}"/>${extra}`,
    '</svg>',
  ].join('\n');
}
