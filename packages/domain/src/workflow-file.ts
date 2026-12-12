// WF-002: 워크플로 파일(JSON·PNG·WebP)에서 workflow / prompt 메타데이터를 읽는다.
// 순수 TypeScript(외부 import 없음).

export interface WorkflowFileData {
  workflow?: unknown;
  prompt?: unknown;
}

type RecordVal = Record<string, unknown>;
type WorkflowReader = (bytes: Uint8Array) => WorkflowFileData | undefined;

const UTF8 = new TextDecoder();
const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10] as const;

function isRecord(v: unknown): v is RecordVal {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** ComfyUI API 그래프(노드 id → `{ class_type, inputs }`) 형태인지 판별한다(SSoT). */
export function isApiGraph(v: unknown): boolean {
  if (!isRecord(v)) return false;
  const vals = Object.values(v);
  return vals.length > 0 && vals.every((n) => isRecord(n) && Boolean(n.class_type));
}

function ascii(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + len));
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

/** PNG·WebP 메타데이터에서 workflow/prompt JSON을 수집하는 공통 버퍼. */
function createMetaBag() {
  let workflow: unknown;
  let prompt: unknown;
  return {
    put(rawKey: string, rawJson: string) {
      const key = normalizeKey(rawKey);
      if (!key) return;
      const val = tryJson(rawJson);
      if (val === undefined) return;
      if (key === 'workflow') workflow = val;
      else prompt = val;
    },
    finish(): WorkflowFileData | undefined {
      if (workflow === undefined && prompt === undefined) return undefined;
      return {
        ...(workflow !== undefined ? { workflow } : {}),
        ...(prompt !== undefined ? { prompt } : {}),
      };
    },
  };
}

function readJsonWorkflow(bytes: Uint8Array): WorkflowFileData | undefined {
  const parsed = tryJson(UTF8.decode(bytes));
  if (!isRecord(parsed) || 'templates' in parsed) return undefined;
  if (isApiGraph(parsed)) return { prompt: parsed };
  if (Array.isArray(parsed.nodes)) return { workflow: parsed };
  return undefined;
}

type PngText = (bytes: Uint8Array, start: number, end: number) => readonly [string, string] | undefined;

/** tEXt: 키 \0 값. */
const readTExt: PngText = (bytes, start, end) => {
  const zero = bytes.indexOf(0, start);
  if (zero === -1 || zero >= end) return undefined;
  return [UTF8.decode(bytes.subarray(start, zero)), UTF8.decode(bytes.subarray(zero + 1, end))];
};

/** iTXt(압축 없음만): 키 \0 압축표시 방식 언어 \0 번역키 \0 값. */
const readITxt: PngText = (bytes, start, end) => {
  const kZero = bytes.indexOf(0, start);
  if (kZero === -1 || kZero + 3 > end || bytes[kZero + 1] !== 0) return undefined;
  const langZero = bytes.indexOf(0, kZero + 3);
  const transZero = langZero !== -1 ? bytes.indexOf(0, langZero + 1) : -1;
  if (transZero === -1 || transZero >= end) return undefined;
  return [UTF8.decode(bytes.subarray(start, kZero)), UTF8.decode(bytes.subarray(transZero + 1, end))];
};

/** 글 조각 종류별 해석(Strategy). */
const PNG_TEXT: Record<string, PngText> = { tEXt: readTExt, iTXt: readITxt };

function readPngWorkflow(bytes: Uint8Array): WorkflowFileData | undefined {
  if (bytes.length < 8 || PNG_SIG.some((b, i) => bytes[i] !== b)) return undefined;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bag = createMetaBag();
  let pos = 8;

  while (pos + 12 <= bytes.length) {
    const len = dv.getUint32(pos, false);
    const type = ascii(bytes, pos + 4, 4);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) break;

    const entry = PNG_TEXT[type]?.(bytes, dataStart, dataEnd);
    if (entry) bag.put(entry[0], entry[1]);

    pos = dataEnd + 4;
  }

  return bag.finish();
}

function readWebpWorkflow(bytes: Uint8Array): WorkflowFileData | undefined {
  if (bytes.length < 12) return undefined;
  if (ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WEBP') return undefined;

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const fourcc = ascii(bytes, pos, 4);
    const size = dv.getUint32(pos + 4, true);
    const dataStart = pos + 8;
    const dataEnd = Math.min(dataStart + size, bytes.length);
    if (fourcc === 'EXIF') return parseExifTiff(bytes.subarray(dataStart, dataEnd));
    pos = dataStart + size + (size % 2);
  }
  return undefined;
}

interface Tiff {
  tiff: Uint8Array;
  dv: DataView;
  little: boolean;
  ifd: number;
}

/** Exif 머리(선택)를 건너뛰고 TIFF 머리를 확인한다. 첫 IFD가 범위 밖이면 undefined. */
function openTiff(exif: Uint8Array): Tiff | undefined {
  const start = exif.length >= 6 && ascii(exif, 0, 4) === 'Exif' && exif[4] === 0 && exif[5] === 0 ? 6 : 0;
  const tiff = exif.subarray(start);
  if (tiff.length < 8) return undefined;
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  const big = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!little && !big) return undefined;
  const dv = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  if (dv.getUint16(2, little) !== 42) return undefined;
  const ifd = dv.getUint32(4, little);
  if (ifd + 2 > tiff.length) return undefined;
  return { tiff, dv, little, ifd };
}

/** IFD 항목 하나: ASCII 값 '키:값'이면 [키, 값]. */
function exifText({ tiff, dv, little }: Tiff, entry: number): readonly [string, string] | undefined {
  const type = dv.getUint16(entry + 2, little);
  const len = dv.getUint32(entry + 4, little);
  if (type !== 2 || len === 0) return undefined;
  const valOffset = len <= 4 ? entry + 8 : dv.getUint32(entry + 8, little);
  if (valOffset + len > tiff.length) return undefined;
  const raw = tiff.subarray(valOffset, valOffset + len);
  const end = raw[raw.length - 1] === 0 ? raw.length - 1 : raw.length;
  const text = UTF8.decode(raw.subarray(0, end));
  const colon = text.indexOf(':');
  if (colon === -1) return undefined;
  return [text.slice(0, colon), text.slice(colon + 1)];
}

function parseExifTiff(exif: Uint8Array): WorkflowFileData | undefined {
  const t = openTiff(exif);
  if (!t) return undefined;
  const count = t.dv.getUint16(t.ifd, t.little);
  const bag = createMetaBag();
  for (let i = 0; i < count; i++) {
    const entry = t.ifd + 2 + i * 12;
    if (entry + 12 > t.tiff.length) break;
    const kv = exifText(t, entry);
    if (kv) bag.put(kv[0], kv[1]);
  }
  return bag.finish();
}

/** GoF Strategy: 확장자별 메타데이터 추출기. */
const READERS: Record<string, WorkflowReader> = {
  '.json': readJsonWorkflow,
  '.png': readPngWorkflow,
  '.webp': readWebpWorkflow,
};

/** 업로드된 워크플로 파일(.json·.png·.webp)에서 workflow / prompt를 꺼낸다. */
export function readWorkflowFile(name: string, bytes: Uint8Array): WorkflowFileData | undefined {
  const dot = name.lastIndexOf('.');
  if (dot < 0) return undefined;
  return READERS[name.slice(dot).toLowerCase()]?.(bytes);
}
