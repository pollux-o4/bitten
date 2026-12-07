// EDIT-002: 이미지 파일 머리에서 형식·크기를 읽는다(디코드하지 않는다).
export interface ImageInfo {
  readonly type: 'png' | 'jpeg' | 'webp';
  readonly width: number;
  readonly height: number;
}

const ascii = (b: Uint8Array, at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const u16 = (b: Uint8Array, at: number) => ((b[at] ?? 0) << 8) | (b[at + 1] ?? 0);
const le24 = (b: Uint8Array, at: number) => (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8) | ((b[at + 2] ?? 0) << 16);

function jpeg(b: Uint8Array): ImageInfo | undefined {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return undefined;
    const m = b[i + 1] ?? 0;
    // SOF0~15(DHT C4·JPG C8·DAC CC 제외)에 높이·너비가 있다.
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
      return { type: 'jpeg', height: u16(b, i + 5), width: u16(b, i + 7) };
    i += 2 + u16(b, i + 2);
  }
  return undefined;
}

function webp(b: Uint8Array): ImageInfo | undefined {
  const at = (k: number) => b[k] ?? 0;
  if (ascii(b, 12, 'VP8X')) return { type: 'webp', width: 1 + le24(b, 24), height: 1 + le24(b, 27) };
  if (ascii(b, 12, 'VP8L'))
    return {
      type: 'webp',
      width: 1 + (((at(22) & 0x3f) << 8) | at(21)),
      height: 1 + (((at(24) & 0x0f) << 10) | (at(23) << 2) | ((at(22) & 0xc0) >> 6)),
    };
  if (ascii(b, 12, 'VP8 '))
    return { type: 'webp', width: (at(26) | (at(27) << 8)) & 0x3fff, height: (at(28) | (at(29) << 8)) & 0x3fff };
  return undefined;
}

export function imageInfo(b: Uint8Array): ImageInfo | undefined {
  let info: ImageInfo | undefined;
  if (b.length >= 24 && b[0] === 0x89 && ascii(b, 1, 'PNG'))
    info = {
      type: 'png',
      width: new DataView(b.buffer, b.byteOffset).getUint32(16),
      height: new DataView(b.buffer, b.byteOffset).getUint32(20),
    };
  else if (b[0] === 0xff && b[1] === 0xd8) info = jpeg(b);
  else if (b.length >= 30 && ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) info = webp(b);
  return info && info.width > 0 && info.height > 0 ? info : undefined;
}
