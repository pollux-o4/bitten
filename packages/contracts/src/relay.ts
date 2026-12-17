export const MAX_RELAY_FRAME_BYTES = 8 * 1024 * 1024;

export type RelayHeader = [string, string];

export type RelayFrame =
  | {
      t: 'req';
      id: number;
      method: string;
      path: string;
      headers: RelayHeader[];
      body?: Uint8Array;
    }
  | {
      t: 'res';
      id: number;
      status: number;
      headers: RelayHeader[];
      body?: Uint8Array;
    }
  | { t: 'ping' }
  | { t: 'pong' };

export type RelayDecodeError = { error: string };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

const HOP_BY_HOP_HEADERS = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'te', 'trailer']);

const PING_FRAME_BYTES = encodeControlFrame('ping');
const PONG_FRAME_BYTES = encodeControlFrame('pong');

function encodeControlFrame(t: 'ping' | 'pong'): Uint8Array {
  const headerBytes = textEncoder.encode(JSON.stringify({ t }));
  const out = new Uint8Array(4 + headerBytes.byteLength);
  new DataView(out.buffer).setUint32(0, headerBytes.byteLength, false);
  out.set(headerBytes, 4);
  return out;
}

export function encodeFrame(frame: RelayFrame): Uint8Array {
  if (frame.t === 'ping') return PING_FRAME_BYTES;
  if (frame.t === 'pong') return PONG_FRAME_BYTES;

  const body = frame.body;
  const headerObj =
    frame.t === 'req'
      ? {
          t: 'req' as const,
          id: frame.id,
          method: frame.method,
          path: frame.path,
          headers: frame.headers,
          ...(body !== undefined ? { hasBody: true as const } : {}),
        }
      : {
          t: 'res' as const,
          id: frame.id,
          status: frame.status,
          headers: frame.headers,
          ...(body !== undefined ? { hasBody: true as const } : {}),
        };

  const json = JSON.stringify(headerObj);
  const maxHeaderBytes = json.length * 3;
  const bodyLen = body?.byteLength ?? 0;
  const out = new Uint8Array(4 + maxHeaderBytes + bodyLen);
  const { written } = textEncoder.encodeInto(json, out.subarray(4));
  new DataView(out.buffer, out.byteOffset, out.byteLength).setUint32(0, written, false);
  if (body && bodyLen > 0) {
    out.set(body, 4 + written);
  }
  return out.subarray(0, 4 + written + bodyLen);
}

function isHeadersArray(value: unknown): value is RelayHeader[] {
  if (!Array.isArray(value)) return false;
  for (const item of value) {
    if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== 'string' || typeof item[1] !== 'string') {
      return false;
    }
  }
  return true;
}

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value);
}

function extractBody(
  record: Record<string, unknown>,
  bytes: Uint8Array,
  bodyOffset: number,
): { body?: Uint8Array } | RelayDecodeError {
  const hasBody = record.hasBody === true;
  if (!hasBody && bytes.byteLength > bodyOffset) {
    return { error: 'unexpected body bytes' };
  }
  return hasBody ? { body: bytes.subarray(bodyOffset) } : {};
}

function decodeReqFrame(
  record: Record<string, unknown>,
  bytes: Uint8Array,
  bodyOffset: number,
): RelayFrame | RelayDecodeError {
  if (
    !isFiniteInt(record.id) ||
    typeof record.method !== 'string' ||
    typeof record.path !== 'string' ||
    !isHeadersArray(record.headers)
  ) {
    return { error: 'invalid req frame' };
  }
  const extracted = extractBody(record, bytes, bodyOffset);
  if ('error' in extracted) return extracted;
  return {
    t: 'req',
    id: record.id,
    method: record.method,
    path: record.path,
    headers: record.headers,
    ...(extracted.body !== undefined ? { body: extracted.body } : {}),
  };
}

function decodeResFrame(
  record: Record<string, unknown>,
  bytes: Uint8Array,
  bodyOffset: number,
): RelayFrame | RelayDecodeError {
  if (!isFiniteInt(record.id) || !isFiniteInt(record.status) || !isHeadersArray(record.headers)) {
    return { error: 'invalid res frame' };
  }
  const extracted = extractBody(record, bytes, bodyOffset);
  if ('error' in extracted) return extracted;
  return {
    t: 'res',
    id: record.id,
    status: record.status,
    headers: record.headers,
    ...(extracted.body !== undefined ? { body: extracted.body } : {}),
  };
}

export function decodeFrame(bytes: Uint8Array): RelayFrame | RelayDecodeError {
  if (bytes.byteLength > MAX_RELAY_FRAME_BYTES) {
    return { error: `frame exceeds max size (${MAX_RELAY_FRAME_BYTES} bytes)` };
  }
  if (bytes.byteLength < 4) {
    return { error: 'frame too short' };
  }

  const headerLen = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
  const bodyOffset = 4 + headerLen;
  if (headerLen === 0 || bodyOffset > bytes.byteLength) {
    return { error: 'invalid header length' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(textDecoder.decode(bytes.subarray(4, bodyOffset)));
  } catch {
    return { error: 'invalid header json' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { error: 'header must be an object' };
  }

  const record = parsed as Record<string, unknown>;
  if (record.t === 'ping' || record.t === 'pong') {
    return bytes.byteLength > bodyOffset ? { error: 'control frame must not have body' } : { t: record.t };
  }
  if (record.t === 'req') return decodeReqFrame(record, bytes, bodyOffset);
  if (record.t === 'res') return decodeResFrame(record, bytes, bodyOffset);
  return { error: 'unknown frame type' };
}

export function stripHopHeaders(headers: ReadonlyArray<readonly [string, string]>): RelayHeader[] {
  const result: RelayHeader[] = [];
  for (const [name, value] of headers) {
    const lower = name.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower.startsWith('proxy-')) {
      continue;
    }
    result.push([name, value]);
  }
  return result;
}

export interface RequestTable<T = RelayFrame> {
  open(): number | undefined;
  settle(id: number, res: T): boolean;
  pending(): number;
}

export function createRequestTable<T = RelayFrame>(max = 64): RequestTable<T> {
  const active = new Set<number>();
  let nextId = 1;

  return {
    open(): number | undefined {
      if (active.size >= max) return undefined;
      const id = nextId++;
      active.add(id);
      return id;
    },
    settle(id: number, _res: T): boolean {
      return active.delete(id);
    },
    pending(): number {
      return active.size;
    },
  };
}
