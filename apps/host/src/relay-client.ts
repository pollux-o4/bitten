import {
  createRequestTable,
  decodeFrame,
  encodeFrame,
  type RelayFrame,
  type RelayHeader,
  stripHopHeaders,
} from '../../../packages/contracts/src/relay.ts';

export interface RelayStream {
  send(bytes: Uint8Array): void;
  onMessage(handler: (bytes: Uint8Array) => void): () => void;
}

export interface RelayClientOptions {
  targetOrigin: string;
  maxConcurrent?: number;
  forwardedFor?: string;
  fetchImpl?: typeof fetch;
}

export interface RelayClient {
  close(): void;
  pending(): number;
}

const textEncoder = new TextEncoder();

function ensureRemoteHeader(headers: RelayHeader[], forwardedFor: string): RelayHeader[] {
  let found = false;
  const out: RelayHeader[] = headers.map(([name, value]) => {
    if (name.toLowerCase() === 'x-forwarded-for') {
      found = true;
      return [name, `${value}, ${forwardedFor}`];
    }
    return [name, value];
  });
  if (!found) {
    out.push(['x-forwarded-for', forwardedFor]);
  }
  return out;
}

function toFetchHeaders(headers: RelayHeader[]): Headers {
  const out = new Headers();
  for (const [name, value] of headers) {
    out.append(name, value);
  }
  return out;
}

function fromFetchHeaders(headers: Headers): RelayHeader[] {
  const raw: RelayHeader[] = [];
  headers.forEach((value, name) => {
    raw.push([name, value]);
  });
  return stripHopHeaders(raw);
}

export function createRelayClient(stream: RelayStream, options: RelayClientOptions): RelayClient {
  const table = createRequestTable<RelayFrame>(options.maxConcurrent ?? 64);
  const forwardedFor = options.forwardedFor ?? 'relay';
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  async function handleReq(frame: Extract<RelayFrame, { t: 'req' }>): Promise<void> {
    const slotId = table.open();
    if (slotId === undefined) {
      const busy: RelayFrame = {
        t: 'res',
        id: frame.id,
        status: 503,
        headers: [['content-type', 'text/plain; charset=utf-8']],
        body: textEncoder.encode('relay concurrency limit exceeded'),
      };
      stream.send(encodeFrame(busy));
      return;
    }

    let resFrame: RelayFrame = { t: 'res', id: frame.id, status: 502, headers: [] };
    try {
      const cleanHeaders = ensureRemoteHeader(stripHopHeaders(frame.headers), forwardedFor);
      const url = new URL(frame.path, options.targetOrigin).toString();
      const hasBody = frame.body !== undefined && frame.method !== 'GET' && frame.method !== 'HEAD';
      const response = await fetchImpl(url, {
        method: frame.method,
        headers: toFetchHeaders(cleanHeaders),
        ...(hasBody && frame.body ? { body: Buffer.from(frame.body) } : {}),
        redirect: 'manual',
      });
      const resBody = new Uint8Array(await response.arrayBuffer());
      resFrame = {
        t: 'res',
        id: frame.id,
        status: response.status,
        headers: fromFetchHeaders(response.headers),
        ...(resBody.byteLength > 0 ? { body: resBody } : {}),
      };
    } catch {
      resFrame = {
        t: 'res',
        id: frame.id,
        status: 502,
        headers: [['content-type', 'text/plain; charset=utf-8']],
        body: textEncoder.encode('relay upstream error'),
      };
    } finally {
      table.settle(slotId, resFrame);
    }
    stream.send(encodeFrame(resFrame));
  }

  const unsubscribe = stream.onMessage((bytes) => {
    const frame = decodeFrame(bytes);
    if ('error' in frame) {
      return;
    }
    if (frame.t === 'ping') {
      stream.send(encodeFrame({ t: 'pong' }));
      return;
    }
    if (frame.t === 'req') {
      void handleReq(frame);
    }
  });

  return {
    close() {
      unsubscribe();
    },
    pending() {
      return table.pending();
    },
  };
}
