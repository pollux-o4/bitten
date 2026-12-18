import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { compress, type Encoding, encodeBody } from './compress.ts';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function isExcludedPrefix(pathname: string): boolean {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/__kept' ||
    pathname.startsWith('/__kept/') ||
    pathname === '/comfy' ||
    pathname.startsWith('/comfy/')
  );
}

function hasFileExtension(pathname: string): boolean {
  const lastSlash = pathname.lastIndexOf('/');
  const lastDot = pathname.lastIndexOf('.');
  return lastDot > lastSlash;
}

function acceptsHtml(req: IncomingMessage): boolean {
  const accept = req.headers.accept;
  if (!accept) return true;
  return accept.includes('text/html') || accept.includes('*/*');
}

// PERF-001: 해시 이름 산출물은 영구 캐시, 셸은 매번 확인. 압축 결과는 수정 시각이 같으면 재사용.
const IMMUTABLE = 'public, max-age=31536000, immutable';
const packed = new Map<string, { mtime: number; out: Partial<Record<Encoding, Promise<Buffer>>> }>();
const cachedFor = (filePath: string, mtime: number, body: Buffer) => (enc: Encoding) => {
  let entry = packed.get(filePath);
  if (entry?.mtime !== mtime) {
    entry = { mtime, out: {} };
    packed.set(filePath, entry);
  }
  entry.out[enc] ??= compress(body, enc, 'static');
  return entry.out[enc];
};

async function sendFile(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  immutable: boolean,
): Promise<boolean> {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return false;
    const type = MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
    const raw = await readFile(filePath);
    const { body, headers } = await encodeBody(
      { method: 'GET', headers: req.headers },
      type,
      raw,
      'static',
      cachedFor(filePath, info.mtimeMs, raw),
    );
    res.writeHead(200, { 'content-type': type, 'cache-control': immutable ? IMMUTABLE : 'no-cache', ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  } catch {
    return false;
  }
}

function isAssetPrefix(pathname: string): boolean {
  return pathname === '/assets' || pathname.startsWith('/assets/');
}

function resolveStaticTarget(
  req: IncomingMessage,
  pathname: string,
  root: string,
  rootPrefix: string,
  indexPath: string,
): string | null {
  if (isExcludedPrefix(pathname)) return null;
  if (pathname === '/' || pathname === '/index.html') return indexPath;
  if (hasFileExtension(pathname)) {
    const candidate = resolve(root, `.${pathname}`);
    return candidate.startsWith(rootPrefix) ? candidate : null;
  }
  if (isAssetPrefix(pathname) || !acceptsHtml(req)) return null;
  return indexPath;
}

export function createStaticHandler(webDir: string) {
  const root = resolve(webDir);
  const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;
  const indexPath = resolve(root, 'index.html');

  return async (req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> => {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') return false;
    const target = resolveStaticTarget(req, pathname, root, rootPrefix, indexPath);
    return target ? sendFile(req, res, target, target !== indexPath && isAssetPrefix(pathname)) : false;
  };
}
