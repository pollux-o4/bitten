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

type SerializedHeader =
  | {
      t: 'req';
      id: number;
      method: string;
      path: string;
      headers: RelayHeader[];
      hasBody?: true;
    }
  | {
      t: 'res';
      id: number;
      status: number;
      headers: RelayHeader[];
      hasBody?: true;
    }
  | { t: 'ping' }
  | { t: 'pong' };

export function encodeFrame(frame: RelayFrame): Uint8Array {
  let headerObj: SerializedHeader;
  let body: Uint8Array | undefined;

  if (frame.t === 'req') {
    body = frame.body;
    headerObj = {
      t: 'req',
      id: frame.id,
      method: frame.method,
      path: frame.path,
      headers: frame.headers,
      ...(body !== undefined ? { hasBody: true as const } : {}),
    };
  } else if (frame.t === 'res') {
    body = frame.body;
    headerObj = {
      t: 'res',
      id: frame.id,
      status: frame.status,
      headers: frame.headers,
      ...(body !== undefined ? { hasBody: true as const } : {}),
    };
  } else {
    headerObj = { t: frame.t };
  }

  const headerBytes = textEncoder.encode(JSON.stringify(headerObj));
  const bodyLen = body?.byteLength ?? 0;
  const out = new Uint8Array(4 + headerBytes.byteLength + bodyLen);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  view.setUint32(0, headerBytes.byteLength, false);
  out.set(headerBytes, 4);
  if (body && bodyLen > 0) {
    out.set(body, 4 + headerBytes.byteLength);
  }
  return out;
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
  const hasBody = record.hasBody === true;
  if (!hasBody && bytes.byteLength > bodyOffset) {
    return { error: 'unexpected body bytes' };
  }
  const base = { t: 'req' as const, id: record.id, method: record.method, path: record.path, headers: record.headers };
  return hasBody ? { ...base, body: bytes.slice(bodyOffset) } : base;
}

function decodeResFrame(
  record: Record<string, unknown>,
  bytes: Uint8Array,
  bodyOffset: number,
): RelayFrame | RelayDecodeError {
  if (!isFiniteInt(record.id) || !isFiniteInt(record.status) || !isHeadersArray(record.headers)) {
    return { error: 'invalid res frame' };
  }
  const hasBody = record.hasBody === true;
  if (!hasBody && bytes.byteLength > bodyOffset) {
    return { error: 'unexpected body bytes' };
  }
  const base = { t: 'res' as const, id: record.id, status: record.status, headers: record.headers };
  return hasBody ? { ...base, body: bytes.slice(bodyOffset) } : base;
}

export function decodeFrame(bytes: Uint8Array): RelayFrame | RelayDecodeError {
  if (bytes.byteLength > MAX_RELAY_FRAME_BYTES) {
    return { error: `frame exceeds max size (${MAX_RELAY_FRAME_BYTES} bytes)` };
  }
  if (bytes.byteLength < 4) {
    return { error: 'frame too short' };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = view.getUint32(0, false);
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
  if (record.t === 'req') {
    return decodeReqFrame(record, bytes, bodyOffset);
  }
  if (record.t === 'res') {
    return decodeResFrame(record, bytes, bodyOffset);
  }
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
      if (active.size >= max) {
        return undefined;
      }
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
