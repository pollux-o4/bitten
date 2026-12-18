import type { IncomingMessage, ServerResponse } from 'node:http';
import { type AssetFileSize, type McpStatusDto, sseFrame } from '@bitten/contracts';
import { PROTOBUF_TYPE, type Wire } from '@bitten/contracts/wire';
import * as v from 'valibot';
import type { AssetService } from '../assets.ts';
import type { AssistService } from '../assist.ts';
import type { HostDeps } from '../deps.ts';
import { HttpError } from '../errors.ts';
import type { LinkInbound, LinkService } from '../link-service.ts';
import type { MemberPasskeys } from '../member-passkey.ts';
import type { Catalog } from '../model-catalog.ts';
import type { OwnerPairing } from '../owner-pairing.ts';
import type { PlanService } from '../plan.ts';
import type { Rendition } from '../renditions.ts';
import type { SharePolicy, Who } from '../share.ts';
import type { MemberAccounts } from '../share-account.ts';
import type { SharedGallery } from '../shared-gallery.ts';
import type { VaultService } from '../vault.ts';
import { encodeBody } from './compress.ts';

export type Params = Record<string, string>;
export type RouteResult =
  | { status?: number; json: unknown; headers?: Record<string, string> }
  | { file: Uint8Array; type: string; cache: string; etag?: string; disposition?: string }
  | { status: 204 | 304; headers?: Record<string, string> }
  | { sse: (signal: AbortSignal) => AsyncIterable<unknown> };

export interface Route {
  method: string;
  segments: string[];
  handler: (ctx: RouteCtx) => Promise<RouteResult> | RouteResult;
}

interface RouteCtx {
  deps: Required<HostDeps>;
  assets: AssetService;
  assist: AssistService;
  renditions: Record<AssetFileSize, Rendition>;
  vault: VaultService;
  plan: PlanService;
  catalog: () => Promise<Catalog>;
  share: SharePolicy;
  passkeys: MemberPasskeys;
  accounts: MemberAccounts;
  pairing: OwnerPairing;
  gallery: SharedGallery;
  link: LinkService;
  linkInbound?: LinkInbound | undefined;
  rawBody?: Uint8Array | undefined;
  mcpStatus: () => McpStatusDto;
  who: Who;
  url: URL;
  params: Params;
  req: IncomingMessage;
}

export function route(method: string, path: string, handler: Route['handler']): Route {
  return { method, segments: path.split('/').filter(Boolean), handler };
}

export const MAX_UPLOAD = 20 * 1024 * 1024;

export async function readBytes(req: IncomingMessage, limit: number): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new HttpError(413, 'too large', 'request.invalid');
    chunks.push(chunk as Buffer);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

const MAX_JSON = 1024 * 1024;
export const MAX_WORKFLOW = 8 * 1024 * 1024;

export async function readJson(req: IncomingMessage, limit = MAX_JSON): Promise<unknown> {
  const bytes = await readBytes(req, limit);
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid json', 'request.invalid');
  }
}

// ADR-0028
export async function readWire<T>(req: IncomingMessage, wire: Wire<T>, limit: number): Promise<T> {
  const ct = req.headers['content-type']?.split(';', 1)[0]?.trim().toLowerCase();
  if (ct !== PROTOBUF_TYPE) throw new HttpError(415, 'unsupported media type', 'upload.type');
  const bytes = await readBytes(req, limit);
  let raw: unknown;
  try {
    raw = wire.decode(bytes);
  } catch {
    throw new HttpError(400, 'invalid protobuf', 'request.invalid');
  }
  return parseDto(wire.dto, raw);
}

export function parseDto<TSchema extends v.GenericSchema>(schema: TSchema, data: unknown): v.InferOutput<TSchema> {
  const res = v.safeParse(schema, data);
  if (!res.success) {
    throw new HttpError(400, res.issues.map((i) => i.message).join(', '), 'request.invalid');
  }
  return res.output;
}

async function writeSse(res: ServerResponse, sse: Extract<RouteResult, { sse: unknown }>['sse']): Promise<void> {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-store',
    connection: 'keep-alive',
  });
  const ac = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) ac.abort();
  });
  try {
    for await (const data of sse(ac.signal)) {
      if (res.writableEnded) break;
      res.write(sseFrame(data));
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
}

export async function writeResult(res: ServerResponse, result: RouteResult, req?: IncomingMessage): Promise<void> {
  if ('sse' in result) return writeSse(res, result.sse);
  if ('json' in result) {
    const raw = Buffer.from(JSON.stringify(result.json));
    const { body, headers } = req
      ? await encodeBody(req, 'application/json', raw, 'dynamic')
      : { body: raw, headers: {} };
    const prior = res.getHeader('vary');
    if (prior && headers.vary) headers.vary = `${String(prior)}, ${headers.vary}`;
    res
      .writeHead(result.status ?? 200, { 'content-type': 'application/json', ...result.headers, ...headers })
      .end(body);
  } else if ('file' in result) {
    res
      .writeHead(200, {
        'content-type': result.type,
        'cache-control': result.cache,
        ...(result.etag ? { etag: result.etag } : {}),
        ...(result.disposition ? { 'content-disposition': result.disposition } : {}),
      })
      .end(result.file);
  } else {
    res.writeHead(result.status, result.headers).end();
  }
}

export function writeError(res: ServerResponse, err: unknown): void {
  if (err instanceof HttpError) {
    res.writeHead(err.status, { 'content-type': 'application/json' }).end(
      JSON.stringify({
        error: err.message,
        code: err.code,
        ...(err.params ? { params: err.params } : {}),
      }),
    );
    return;
  }
  console.error(err);
  res.writeHead(500).end();
}
