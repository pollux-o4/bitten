import { markShape as m } from '../tokens/tokens';

/**
 * 기다림 그림(UI-012): 브랜드 마크가 시계 방향으로 한 입씩 더 베어 먹히고, 부스러기가 떨어지고, 다시 차오른다.
 * 첫 장면 = 브랜드 마크 그대로. Vue 부품(BLoader)과 첫 HTML(앱 코드가 오기 전)이 같은 그림을 쓴다.
 * 움직임은 bite-loader.css. 사용자 글자가 들어가지 않는 고정 그림이라 문자열로 둔다.
 */
const R = Math.hypot(m.bite.cx - m.body.cx, m.bite.cy - m.body.cy);
const at = (deg: number, r: number) => ({
  cx: +(m.body.cx + R * Math.cos((deg * Math.PI) / 180)).toFixed(1),
  cy: +(m.body.cy + R * Math.sin((deg * Math.PI) / 180)).toFixed(1),
  r,
});
/** 두 번째·세 번째 입: 첫 입(브랜드)에서 시계 방향으로, 갈수록 조금 작게 */
export const biteSteps = [at(30, 12), at(115, 10.5)] as const;

const crumb = (cls: string, x: number, y: number, s: number) =>
  `<rect class="${cls}" x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="${s / 4}" fill="currentColor"/>`;

export function biteLoaderSvg(id: string): string {
  const [b2, b3] = biteSteps;
  const v = m.view;
  return (
    `<svg class="bl-svg" viewBox="0 0 ${v} ${v}" overflow="visible" aria-hidden="true" focusable="false">` +
    `<mask id="${id}" maskUnits="userSpaceOnUse" x="-8" y="-8" width="${v + 16}" height="${v + 16}">` +
    `<rect x="-8" y="-8" width="${v + 16}" height="${v + 16}" fill="#fff"/>` +
    `<circle cx="${m.bite.cx}" cy="${m.bite.cy}" r="${m.bite.r}"/>` +
    `<circle class="bl-bite bl-b2" cx="${b2.cx}" cy="${b2.cy}" r="${b2.r}"/>` +
    `<circle class="bl-bite bl-b3" cx="${b3.cx}" cy="${b3.cy}" r="${b3.r}"/>` +
    `</mask>` +
    `<circle class="bl-body" cx="${m.body.cx}" cy="${m.body.cy}" r="${m.body.r}" fill="currentColor" mask="url(#${id})"/>` +
    crumb('bl-crumb bl-c1', m.crumb.x + m.crumb.size / 2, m.crumb.y + m.crumb.size / 2, m.crumb.size) +
    crumb('bl-crumb bl-c2', b2.cx + 4, b2.cy + 3, 7) +
    crumb('bl-crumb bl-c3', b3.cx - 3, b3.cy + 4, 6) +
    `</svg>`
  );
}
