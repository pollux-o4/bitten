import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { markShape as m } from '../tokens/tokens';
import { biteLoaderSvg, biteSteps } from './bite-loader';

const css = readFileSync(new URL('./bite-loader.css', import.meta.url), 'utf8');

describe('UI-012 기다림 그림', () => {
  it('ui_012_loader_bites_on_rim: 더 베는 입은 첫 입과 같은 거리의 몸통 가장자리에 있고 그림 안에 든다', () => {
    const rim = Math.hypot(m.bite.cx - m.body.cx, m.bite.cy - m.body.cy);
    for (const b of biteSteps) {
      expect(Math.hypot(b.cx - m.body.cx, b.cy - m.body.cy)).toBeCloseTo(rim, 0);
      expect(b.r).toBeLessThan(m.bite.r);
      expect(Math.min(b.cx, b.cy)).toBeGreaterThan(0);
      expect(Math.max(b.cx, b.cy)).toBeLessThan(m.view);
    }
  });
  it('ui_012_loader_starts_as_mark: 첫 장면은 브랜드 마크(더 베는 입은 0, 첫 부스러기는 보임)', () => {
    expect(css).toMatch(/@keyframes bl-b2 \{\s*0%,\s*22% \{\s*transform: scale\(0\)/);
    expect(css).toMatch(/@keyframes bl-b3 \{\s*0%,\s*50% \{\s*transform: scale\(0\)/);
    expect(css).toMatch(/@keyframes bl-c1 \{\s*0%,\s*4% \{\s*transform: none;\s*opacity: 1/);
  });
  it('ui_012_loader_reduced_motion: 동작 줄이기면 베어 물기를 멈춘다', () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{[^@]*animation: none/);
  });
  it('ui_012_loader_unique_mask: 마스크 이름은 부르는 쪽이 정해 여러 개가 겹치지 않는다', () => {
    const a = biteLoaderSvg('bl-a');
    expect(a).toContain('<mask id="bl-a"');
    expect(a).toContain('mask="url(#bl-a)"');
  });
});
