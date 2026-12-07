// WF-002: 워크플로 파일(JSON·PNG·WebP)에서 workflow / prompt 메타데이터를 읽는다.
// 순수 TypeScript(외부 import 없음).

type RecordVal = Record<string, unknown>;

function isRecord(v: unknown): v is RecordVal {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isApiPrompt(v: unknown): boolean {
  if (!isRecord(v)) return false;
  const vals = Object.values(v);
  return vals.length > 0 && vals.every((n) => isRecord(n) && Boolean(n.class_type));
}

function tryJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function normalizeKey(key: string): 'workflow' | 'prompt' | undefined {
  if (key === 'workflow' || key === 'Workflow') return 'workflow';
  if (key === 'prompt' || key === 'Prompt') return 'prompt';
  return undefined;
}

function readJsonWorkflow(bytes: Uint8Array): { workflow?: unknown; prompt?: unknown } | undefined {
  const parsed = tryJson(new TextDecoder().decode(bytes));
  if (!isRecord(parsed) || 'templates' in parsed) return undefined;
  if (isApiPrompt(parsed)) return { prompt: parsed };
  if (Array.isArray(parsed.nodes)) return { workflow: parsed };
  return undefined;
}

function readPngWorkflow(bytes: Uint8Array): { workflow?: unknown; prompt?: unknown } | undefined {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 8 || sig.some((b, i) => bytes[i] !== b)) return undefined;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf8 = new TextDecoder();
  let workflow: unknown;
  let prompt: unknown;
  let pos = 8;

  while (pos + 12 <= bytes.length) {
    const len = dv.getUint32(pos, false);
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;

    if (type === 'tEXt') {
      const zero = bytes.indexOf(0, dataStart);
      if (zero !== -1 && zero < dataEnd) {
        const key = normalizeKey(utf8.decode(bytes.subarray(dataStart, zero)));
        if (key) {
          const val = tryJson(utf8.decode(bytes.subarray(zero + 1, dataEnd)));
          if (val !== undefined) {
            if (key === 'workflow') workflow = val;
            else prompt = val;
          }
        }
      }
    } else if (type === 'iTXt') {
      const kZero = bytes.indexOf(0, dataStart);
      if (kZero !== -1 && kZero + 3 <= dataEnd) {
        const key = normalizeKey(utf8.decode(bytes.subarray(dataStart, kZero)));
        const compressionFlag = bytes[kZero + 1];
        if (key && compressionFlag === 0) {
          const langZero = bytes.indexOf(0, kZero + 3);
          const transZero = langZero !== -1 ? bytes.indexOf(0, langZero + 1) : -1;
          if (transZero !== -1 && transZero < dataEnd) {
            const val = tryJson(utf8.decode(bytes.subarray(transZero + 1, dataEnd)));
            if (val !== undefined) {
              if (key === 'workflow') workflow = val;
              else prompt = val;
            }
          }
        }
      }
    }

    pos = dataEnd + 4;
  }

  if (workflow === undefined && prompt === undefined) return undefined;
  return { ...(workflow !== undefined ? { workflow } : {}), ...(prompt !== undefined ? { prompt } : {}) };
}

function readWebpWorkflow(bytes: Uint8Array): { workflow?: unknown; prompt?: unknown } | undefined {
  if (bytes.length < 12) return undefined;
  const ascii = (start: number, len: number) => String.fromCharCode(...bytes.subarray(start, start + len));
  if (ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WEBP') return undefined;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const fourcc = ascii(pos, 4);
    const size = dv.getUint32(pos + 4, true);
    const dataStart = pos + 8;
    const dataEnd = Math.min(dataStart + size, bytes.length);
    if (fourcc === 'EXIF') {
      return parseExifTiff(bytes.subarray(dataStart, dataEnd));
    }
    pos = dataStart + size + (size % 2);
  }
  return undefined;
}

function parseExifTiff(exif: Uint8Array): { workflow?: unknown; prompt?: unknown } | undefined {
  let start = 0;
  if (
    exif.length >= 6 &&
    exif[0] === 0x45 &&
    exif[1] === 0x78 &&
    exif[2] === 0x69 &&
    exif[3] === 0x66 &&
    exif[4] === 0 &&
    exif[5] === 0
  ) {
    start = 6;
  }
  const tiff = exif.subarray(start);
  if (tiff.length < 8) return undefined;

  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return undefined;

  const dv = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  if (dv.getUint16(2, little) !== 42) return undefined;

  const ifdOffset = dv.getUint32(4, little);
  if (ifdOffset + 2 > tiff.length) return undefined;

  const count = dv.getUint16(ifdOffset, little);
  const utf8 = new TextDecoder();
  let workflow: unknown;
  let prompt: unknown;

  for (let i = 0; i < count; i++) {
    const entry = ifdOffset + 2 + i * 12;
    if (entry + 12 > tiff.length) break;
    const type = dv.getUint16(entry + 2, little);
    const len = dv.getUint32(entry + 4, little);
    if (type !== 2 || len === 0) continue;

    const valOffset = len <= 4 ? entry + 8 : dv.getUint32(entry + 8, little);
    if (valOffset + len > tiff.length) continue;

    const raw = tiff.subarray(valOffset, valOffset + len);
    const end = raw[raw.length - 1] === 0 ? raw.length - 1 : raw.length;
    const text = utf8.decode(raw.subarray(0, end));
    const colon = text.indexOf(':');
    if (colon === -1) continue;

    const key = normalizeKey(text.slice(0, colon));
    if (!key) continue;
    const val = tryJson(text.slice(colon + 1));
    if (val !== undefined) {
      if (key === 'workflow') workflow = val;
      else prompt = val;
    }
  }

  if (workflow === undefined && prompt === undefined) return undefined;
  return { ...(workflow !== undefined ? { workflow } : {}), ...(prompt !== undefined ? { prompt } : {}) };
}

/** 업로드된 워크플로 파일(.json·.png·.webp)에서 workflow / prompt를 꺼낸다. */
export function readWorkflowFile(
  name: string,
  bytes: Uint8Array,
): { workflow?: unknown; prompt?: unknown } | undefined {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json')) return readJsonWorkflow(bytes);
  if (lower.endsWith('.png')) return readPngWorkflow(bytes);
  if (lower.endsWith('.webp')) return readWebpWorkflow(bytes);
  return undefined;
}
