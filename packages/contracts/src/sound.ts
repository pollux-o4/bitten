// GAL-001 7 · ADR-0034: 결과 바이트 머리로 소리 종류·길이를 정한다(host 자산 기록·친구 기기가 함께 씀).
export interface SoundInfo {
  readonly mime: string;
  readonly duration?: number;
}

const ascii = (b: Uint8Array, at: number, s: string) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const le32 = (b: Uint8Array, at: number) =>
  ((b[at] ?? 0) | ((b[at + 1] ?? 0) << 8) | ((b[at + 2] ?? 0) << 16) | ((b[at + 3] ?? 0) << 24)) >>> 0;
const round = (s: number) => Math.round(s * 100) / 100;

/** FLAC STREAMINFO: 표본률 20비트 · 총 표본 36비트. */
function flac(b: Uint8Array): SoundInfo {
  const at = 18;
  if (b.length < at + 8 || ((b[4] ?? 0) & 0x7f) !== 0) return { mime: 'audio/flac' };
  const rate = ((b[at] ?? 0) << 12) | ((b[at + 1] ?? 0) << 4) | ((b[at + 2] ?? 0) >> 4);
  const total =
    ((b[at + 3] ?? 0) & 0x0f) * 2 ** 32 +
    (((b[at + 4] ?? 0) << 24) >>> 0) +
    ((b[at + 5] ?? 0) << 16) +
    ((b[at + 6] ?? 0) << 8) +
    (b[at + 7] ?? 0);
  return rate > 0 && total > 0 ? { mime: 'audio/flac', duration: round(total / rate) } : { mime: 'audio/flac' };
}

/** WAV: fmt의 초당 바이트 · data 크기. */
function wav(b: Uint8Array): SoundInfo {
  let byteRate = 0;
  for (let i = 12; i + 8 <= b.length; ) {
    const size = le32(b, i + 4);
    if (ascii(b, i, 'fmt ')) byteRate = le32(b, i + 16);
    if (ascii(b, i, 'data'))
      return byteRate > 0 ? { mime: 'audio/wav', duration: round(size / byteRate) } : { mime: 'audio/wav' };
    i += 8 + size + (size % 2);
  }
  return { mime: 'audio/wav' };
}

export function soundInfo(b: Uint8Array): SoundInfo | undefined {
  if (ascii(b, 0, 'fLaC')) return flac(b);
  if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'WAVE')) return wav(b);
  if (ascii(b, 0, 'OggS')) return { mime: 'audio/ogg' };
  if (ascii(b, 0, 'ID3') || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0)) return { mime: 'audio/mpeg' };
  if (ascii(b, 4, 'ftyp') && (ascii(b, 8, 'M4A') || ascii(b, 8, 'M4B'))) return { mime: 'audio/mp4' };
  return undefined;
}

/** 자산 기록의 소리 칸(host 기록·친구 기기 칸이 같은 모양을 쓴다). 소리는 크기가 없다. */
export const soundFields = (s: SoundInfo) =>
  ({ width: 0, height: 0, media: 'audio', mime: s.mime, ...(s.duration ? { duration: s.duration } : {}) }) as const;
