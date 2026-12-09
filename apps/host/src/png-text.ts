// 내보내기 PNG에 ComfyUI가 읽는 tEXt(workflow·prompt) 청크를 넣는 코덱.
import { crc32 } from 'node:zlib';

const UTF8_ENC = new TextEncoder();

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

/** PNG 바이트의 IEND 청크 앞에 tEXt 청크(workflow, prompt)를 삽입한다. */
export function embedPngTextChunks(pngBytes: Uint8Array, chunks: Record<string, string>): Uint8Array {
  if (pngBytes.length < 8 || PNG_SIG.some((b, i) => pngBytes[i] !== b)) {
    return pngBytes;
  }
  const textChunks: Uint8Array[] = [];
  for (const [key, value] of Object.entries(chunks)) {
    if (!value) continue;
    const kBytes = UTF8_ENC.encode(key);
    const vBytes = UTF8_ENC.encode(value);
    const data = new Uint8Array(kBytes.length + 1 + vBytes.length);
    data.set(kBytes, 0);
    data[kBytes.length] = 0;
    data.set(vBytes, kBytes.length + 1);

    const chunk = new Uint8Array(12 + data.length);
    const dv = new DataView(chunk.buffer);
    dv.setUint32(0, data.length, false);
    chunk.set([0x74, 0x45, 0x58, 0x74], 4); // 'tEXt'
    chunk.set(data, 8);
    const crc = crc32(chunk.subarray(4, 8 + data.length)) >>> 0;
    dv.setUint32(8 + data.length, crc, false);
    textChunks.push(chunk);
  }
  if (textChunks.length === 0) return pngBytes;

  // IEND 위치 찾기 (보통 마지막 12바이트)
  const iendPos = pngBytes.length >= 12 ? pngBytes.length - 12 : pngBytes.length;
  const before = pngBytes.subarray(0, iendPos);
  const after = pngBytes.subarray(iendPos);
  const extraLen = textChunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(before.length + extraLen + after.length);
  out.set(before, 0);
  let pos = before.length;
  for (const c of textChunks) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(after, pos);
  return out;
}
