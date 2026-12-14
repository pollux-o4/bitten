// 라우트 계약과 요청 본문 도구: 라우트 모듈·라우터·조립이 함께 쓰는 HTTP 경계의 원본.

import type { IncomingMessage, ServerResponse } from 'node:http';
import { type AssetFileSize, type McpStatusDto, PROTOBUF_TYPE, sseFrame, type Wire } from '@bitten/contracts';
import * as v from 'valibot';
import type { AssetService } from '../assets.ts';
import type { AssistService } from '../assist.ts';
import type { HostDeps } from '../deps.ts';
import { HttpError } from '../errors.ts';
import type { MemberPasskeys } from '../member-passkey.ts';
import type { Catalog } from '../model-catalog.ts';
import type { PlanService } from '../plan.ts';
import type { Rendition } from '../renditions.ts';
import type { SharePolicy, Who } from '../share.ts';
import type { MemberAccounts } from '../share-account.ts';
import type { SharedGallery } from '../shared-gallery.ts';
import type { VaultService } from '../vault.ts';

export type Params = Record<string, string>;
export type RouteResult =
  | { status?: number; json: unknown; headers?: Record<string, string> }
  | { file: Uint8Array; type: string; cache: string; etag?: string; disposition?: string }
  | { status: 204 | 304; headers?: Record<string, string> }
  /** 끊기면 signal이 멈춘다. 흘린 값마다 SSE 한 덩어리. */
  | { sse: (signal: AbortSignal) => AsyncIterable<unknown> };

export interface Route {
  method: string;
  segments: string[];
  handler: (ctx: RouteCtx) => Promise<RouteResult> | RouteResult;
}

/** 라우트가 받는 문맥. */
interface RouteCtx {
  deps: Required<HostDeps>;
  assets: AssetService;
  assist: AssistService;
  /** GAL-001: 파일 크기별 응답 규칙. */
  renditions: Record<AssetFileSize, Rendition>;
  vault: VaultService;
  /** LIC-001·REP-001: 이용 등급·오류 보고 동의. */
  plan: PlanService;
  /** HOST-003: 저장소 스냅숏(짧게 기억, 동시 요청은 한 번 읽기). */
  catalog: () => Promise<Catalog>;
  /** SHARE-001: 참여자 정책과 이 요청의 주체(제공자·참여자). */
  share: SharePolicy;
  /** SHARE-004: 방 안 패스키. */
  passkeys: MemberPasskeys;
  accounts: MemberAccounts;
  /** SHARE-006: 공용 갤러리. */
  gallery: SharedGallery;
  /** MCP-001 4: 토큰 설정 여부·마지막 연결. */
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
/** WF-002: 큰 워크플로도 받는다. */
export const MAX_WORKFLOW = 8 * 1024 * 1024;

export async function readJson(req: IncomingMessage, limit = MAX_JSON): Promise<unknown> {
  const bytes = await readBytes(req, limit);
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid json', 'request.invalid');
  }
}

/** ADR-0028: protobuf 본문 → 검증된 DTO. 형식이 다르면 415, 깨졌으면 400, 규칙 위반은 parseDto와 같은 400. */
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

// SSE: 연결이 닫히면 생성기를 멈추고, 끝나면 응답을 닫는다.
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

/** 라우트 결과를 응답으로 쓴다(JSON · 파일 · 빈 응답 · SSE). */
export async function writeResult(res: ServerResponse, result: RouteResult): Promise<void> {
  if ('sse' in result) return writeSse(res, result.sse);
  if ('json' in result) {
    res
      .writeHead(result.status ?? 200, { 'content-type': 'application/json', ...result.headers })
      .end(JSON.stringify(result.json));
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

/** 처리 중 오류를 응답으로: HttpError는 상태·메시지·코드, 나머지는 500(내용은 로그에만). */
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
