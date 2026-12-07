import { describe, expect, it } from 'vitest';
import { imageInfo } from './image.ts';

function pngHeader(width: number, height: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const dv = new DataView(b.buffer);
  dv.setUint32(16, width);
  dv.setUint32(20, height);
  return b;
}

describe('EDIT-002 이미지 머리', () => {
  it('edit_002_reads_png_size', () => {
    expect(imageInfo(pngHeader(1000, 1500))).toEqual({ type: 'png', width: 1000, height: 1500 });
  });

  it('edit_002_reads_jpeg_sof_after_other_segments', () => {
    // SOI, APP0(길이 4), SOF0(h=300, w=400)
    const b = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 1, 44, 1, 144, 3]);
    expect(imageInfo(b)).toEqual({ type: 'jpeg', width: 400, height: 300 });
  });

  it('edit_002_reads_webp_vp8x', () => {
    const b = new Uint8Array(30);
    b.set(new TextEncoder().encode('RIFF'), 0);
    b.set(new TextEncoder().encode('WEBPVP8X'), 8);
    b.set([0xe7, 0x03, 0], 24); // 999 → 1000
    b.set([0xdb, 0x05, 0], 27); // 1499 → 1500
    expect(imageInfo(b)).toEqual({ type: 'webp', width: 1000, height: 1500 });
  });

  it('edit_002_rejects_other_bytes', () => {
    expect(imageInfo(new TextEncoder().encode('GIF89a......'))).toBeUndefined();
    expect(imageInfo(new Uint8Array(3))).toBeUndefined();
  });
});
