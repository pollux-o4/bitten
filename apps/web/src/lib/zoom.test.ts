import { describe, expect, it } from 'vitest';
import { type Frame, isZoomed, pan, settle, toggleAt, UNZOOMED, ZOOM, zoomAt } from './zoom';

const frame: Frame = { stage: { w: 400, h: 300 }, pic: { w: 400, h: 300 } };

describe('gal_001_zoom', () => {
  it('gal_001_zoomAt_pan_settle_toggleAt_and_isZoomed', () => {
    expect(isZoomed(UNZOOMED)).toBe(false);

    // Toggle zooms in to tap scale, then back to UNZOOMED
    const zoomed = toggleAt(UNZOOMED, 50, -30, frame);
    expect(zoomed.s).toBe(ZOOM.tap);
    expect(isZoomed(zoomed)).toBe(true);
    expect(toggleAt(zoomed, 0, 0, frame)).toEqual(UNZOOMED);

    // Live pan beyond bounds applies rubber-band; settle clamps back
    const over = pan(zoomed, 5000, -5000, frame);
    const settled = settle(over, frame);
    expect(Math.abs(over.x)).toBeGreaterThan(Math.abs(settled.x));
    expect(Math.abs(over.y)).toBeGreaterThan(Math.abs(settled.y));

    // Live zoom below 1 stays at floor; settle returns UNZOOMED
    const shrunk = zoomAt(UNZOOMED, 0.5, 0, 0, frame, true);
    expect(shrunk.s).toBe(ZOOM.floor);
    expect(settle(shrunk, frame)).toEqual(UNZOOMED);

    // Zero stage dimension handles rubber safely
    const zeroStage: Frame = { stage: { w: 0, h: 0 }, pic: { w: 100, h: 100 } };
    expect(pan(zoomed, 1000, 1000, zeroStage).s).toBe(ZOOM.tap);
  });
});
