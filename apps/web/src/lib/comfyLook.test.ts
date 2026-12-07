import { describe, expect, it } from 'vitest';
import { linkColor } from './comfyLook';

describe('comfyLook', () => {
  it('wf_002_연결선 색은 ComfyUI 타입 색, 모르는 타입은 기본색', () => {
    expect(linkColor('MODEL')).toBe('#B39DDB');
    expect(linkColor('latent')).toBe('#FF9CF9');
    expect(linkColor('*')).toBe('#99AA99');
  });
});
