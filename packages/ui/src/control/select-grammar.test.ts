import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** 선택 문법 하나(DESIGN.md §2): 켜짐 = 강조색 채움, 들어감(inset)은 누르는 순간에만. 켜짐을 inset으로 그리면 위계가 뒤집힌다. */
const css = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
describe('선택 문법', () => {
  it('켜짐(aria-pressed)은 inset 그림자를 쓰지 않는다', () => {
    const rules = [...css('./neu.css').matchAll(/([^{}]*aria-pressed[^{}]*)\{([^}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, , body] of rules) expect(body).not.toMatch(/--sink|--inset/);
  });
  it('누르는 조작(칩·세그먼트·버튼)은 알약 반경', () => {
    for (const f of ['./BChip.vue', './BPressButton.vue']) expect(css(f)).toMatch(/border-radius:var\(--r-pill\)/);
    expect(css('./BSegmented.vue')).toMatch(/\.seg\{[^}]*border-radius:var\(--r-pill\)/);
  });
});
