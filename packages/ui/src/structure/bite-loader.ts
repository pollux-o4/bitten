import { markSvg } from '../icons/mark-svg.ts';
import { markShape as m } from '../tokens/tokens.ts';

/**
 * UI-012 기다림 그림: 브랜드 마크(markSvg)에 입 두 개·부스러기 두 개를 덧붙인다(Decorator).
 * 첫 장면 = 마크 그대로. 움직임 = bite-loader.css. BLoader와 첫 HTML(vite 플러그인)이 같이 쓴다.
 */
const RIM = Math.hypot(m.bite.cx - m.body.cx, m.bite.cy - m.body.cy);
/** 더 베는 입: 첫 입에서 시계 방향(도) · 반지름 · 그 입에서 튀는 부스러기(중심 기준 위치·크기) */
const STEPS = [
  { deg: 30, r: 12, crumb: { dx: 4, dy: 3, s: 7 } },
  { deg: 115, r: 10.5, crumb: { dx: -3, dy: 4, s: 6 } },
] as const;

export const biteSteps = STEPS.map(({ deg, r, crumb }) => {
  const a = (deg * Math.PI) / 180;
  return { cx: +(m.body.cx + RIM * Math.cos(a)).toFixed(1), cy: +(m.body.cy + RIM * Math.sin(a)).toFixed(1), r, crumb };
});

export function biteLoaderSvg(id: string): string {
  const bites = biteSteps
    .map((b, i) => `<circle class="bl-bite bl-b${i + 2}" cx="${b.cx}" cy="${b.cy}" r="${b.r}"/>`)
    .join('');
  const extra = biteSteps
    .map(({ cx, cy, crumb: { dx, dy, s } }, i) => {
      const x = cx + dx - s / 2;
      const y = cy + dy - s / 2;
      return `<rect class="bl-crumb bl-c${i + 2}" x="${x}" y="${y}" width="${s}" height="${s}" rx="${s / 4}" fill="currentColor"/>`;
    })
    .join('');
  return markSvg({
    id,
    attrs: 'class="bl-svg" overflow="visible" aria-hidden="true" focusable="false"',
    pad: 8,
    bites,
    extra,
    crumbClass: 'bl-crumb bl-c1',
  });
}
