import { HashOrMemoryAdapter, HistoryAdapter } from './router-adapters';
import type { AppRouter, ParsedRoute, RouteKind, RouterAdapter, RouterLocation, RouteTarget } from './router-contract';
import type { View } from './views';

interface StaticRouteDef {
  kind: RouteKind;
  view: View;
}

const EMPTY_RECORD: Record<string, string> = Object.freeze({});

interface ParamRouteDef {
  kind: RouteKind;
  view: View;
  param: string;
}

/** SSoT static route table: O(1) Map lookup. */
const STATIC_ROUTES = new Map<string, StaticRouteDef>([
  ['/', { kind: 'home', view: 'home' }],
  ['/home', { kind: 'home', view: 'home' }],
  ['/gallery', { kind: 'gallery', view: 'gallery' }],
  ['/gallery/messages', { kind: 'gallery.messages', view: 'gallery' }],
  ['/gallery/activity', { kind: 'gallery.activity', view: 'gallery' }],
  ['/settings', { kind: 'settings', view: 'settings' }],
  ['/models', { kind: 'models', view: 'models' }],
  ['/vault', { kind: 'vault', view: 'vault' }],
  ['/install', { kind: 'install', view: 'install' }],
  ['/help', { kind: 'help', view: 'help' }],
]);

/** SSoT parameterized route table keyed by prefix before the final segment: O(1) Map lookup. */
const PARAM_ROUTES = new Map<string, ParamRouteDef>([
  ['workflows', { kind: 'workflow', view: 'workflow', param: 'workflowId' }],
  ['settings', { kind: 'settings', view: 'settings', param: 'section' }],
  ['gallery/posts', { kind: 'gallery.post', view: 'gallery', param: 'postId' }],
  ['gallery/authors', { kind: 'gallery.author', view: 'gallery', param: 'authorId' }],
  ['gallery/messages', { kind: 'gallery.dm', view: 'gallery', param: 'authorId' }],
]);

const LEGACY_TOP_VIEWS = new Set(['home', 'settings', 'models', 'vault', 'install', 'help']);

function decodeSegment(raw: string): string {
  if (!raw) return '';
  if (raw.indexOf('%') === -1) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}

function parseQueryPair(raw: string, start: number, end: number, out: Record<string, string>): void {
  const eq = raw.indexOf('=', start);
  if (eq >= start && eq < end) {
    const k = decodeSegment(raw.slice(start, eq));
    if (k) out[k] = decodeSegment(raw.slice(eq + 1, end));
    return;
  }
  const k = decodeSegment(raw.slice(start, end));
  if (k) out[k] = '';
}

function parseQuery(search: string): Record<string, string> {
  if (!search || search.length <= 1) return EMPTY_RECORD;
  const raw = search.charCodeAt(0) === 63 ? search.slice(1) : search;
  const out: Record<string, string> = {};
  let start = 0;
  while (start <= raw.length) {
    const amp = raw.indexOf('&', start);
    const end = amp < 0 ? raw.length : amp;
    if (end > start) parseQueryPair(raw, start, end, out);
    if (amp < 0) break;
    start = amp + 1;
  }
  return out;
}

function splitInput(input: string | RouterLocation): { pathname: string; search: string; rawHash: string } {
  if (typeof input !== 'string') {
    return {
      pathname: input.pathname,
      search: input.search,
      rawHash: input.hash.charCodeAt(0) === 35 ? input.hash.slice(1) : input.hash,
    };
  }
  const hashIdx = input.indexOf('#');
  const rawHash = hashIdx >= 0 ? input.slice(hashIdx + 1) : '';
  const beforeHash = hashIdx >= 0 ? input.slice(0, hashIdx) : input;
  const searchIdx = beforeHash.indexOf('?');
  const search = searchIdx >= 0 ? beforeHash.slice(searchIdx) : '';
  const rawPath = searchIdx >= 0 ? beforeHash.slice(0, searchIdx) : beforeHash;
  const pathname = rawPath.charCodeAt(0) === 47 ? rawPath : `/${rawPath}`;
  return { pathname, search, rawHash };
}

function matchParamRoute(pathname: string, query: Record<string, string>, rawHash: string): ParsedRoute | null {
  const lastSlash = pathname.lastIndexOf('/');
  if (lastSlash <= 0) return null;
  const paramDef = PARAM_ROUTES.get(pathname.slice(1, lastSlash));
  if (!paramDef) return null;
  const rawParam = pathname.slice(lastSlash + 1);
  if (!rawParam) return null;
  const decoded = decodeSegment(rawParam);
  return {
    kind: paramDef.kind,
    view: paramDef.view,
    params: decoded ? { [paramDef.param]: decoded } : EMPTY_RECORD,
    query,
    hash: rawHash,
  };
}

function resolveLegacyGallery(rest: string): string {
  if (!rest) return '/gallery';
  if (rest === 'activity') return '/gallery/activity';
  if (rest === 'messages') return '/gallery/messages';
  if (rest.startsWith('dm/')) {
    const author = decodeSegment(rest.slice(3));
    return author ? `/gallery/messages/${encodeURIComponent(author)}` : '/gallery/messages';
  }
  const decoded = decodeSegment(rest);
  if (decoded.startsWith('@')) {
    const author = decoded.slice(1);
    return author ? `/gallery/authors/${encodeURIComponent(author)}` : '/gallery';
  }
  return decoded ? `/gallery/posts/${encodeURIComponent(decoded)}` : '/gallery';
}

function serializeQuery(query?: Record<string, string | undefined>): string {
  if (!query) return '';
  let out = '';
  for (const key in query) {
    const val = query[key];
    if (val === undefined) continue;
    out += out ? '&' : '?';
    out += `${encodeURIComponent(key)}=${encodeURIComponent(val)}`;
  }
  return out;
}

export class HybridRouter implements AppRouter {
  constructor(private readonly adapter: RouterAdapter) {}

  current(): ParsedRoute {
    return this.parse(this.adapter.read());
  }

  navigate(to: RouteTarget, opts?: { replace?: boolean; state?: unknown }): void {
    const url = this.serialize(to);
    if (opts?.replace) this.adapter.replace(url, opts.state);
    else this.adapter.push(url, opts?.state);
  }

  setQuery(patch: Record<string, string | undefined>): void {
    const cur = this.current();
    const nextQuery: Record<string, string | undefined> = { ...cur.query, ...patch };
    const target: RouteTarget = { kind: cur.kind, params: cur.params, query: nextQuery };
    if (cur.hash) target.hash = cur.hash;
    const url = this.serialize(target);
    this.adapter.replace(url, this.adapter.state());
  }

  back(): void {
    this.adapter.back();
  }

  subscribe(listener: (route: ParsedRoute) => void): () => void {
    return this.adapter.subscribe(() => listener(this.current()));
  }

  parse(input: string | RouterLocation): ParsedRoute {
    const { pathname, search, rawHash } = splitInput(input);
    const query = search.length > 1 ? parseQuery(search) : EMPTY_RECORD;
    const staticMatch = STATIC_ROUTES.get(pathname);
    if (staticMatch) {
      return { kind: staticMatch.kind, view: staticMatch.view, params: EMPTY_RECORD, query, hash: rawHash };
    }
    return (
      matchParamRoute(pathname, query, rawHash) ?? {
        kind: 'home',
        view: 'home',
        params: EMPTY_RECORD,
        query,
        hash: rawHash,
      }
    );
  }

  serialize(target: RouteTarget): string {
    const p = target.params;
    let pathname: string;
    switch (target.kind) {
      case 'home':
        pathname = '/';
        break;
      case 'gallery':
        pathname = '/gallery';
        break;
      case 'gallery.messages':
        pathname = '/gallery/messages';
        break;
      case 'gallery.activity':
        pathname = '/gallery/activity';
        break;
      case 'settings':
        pathname = p?.section ? `/settings/${encodeURIComponent(p.section)}` : '/settings';
        break;
      case 'models':
        pathname = '/models';
        break;
      case 'vault':
        pathname = '/vault';
        break;
      case 'install':
        pathname = '/install';
        break;
      case 'help':
        pathname = '/help';
        break;
      case 'workflow':
        pathname = `/workflows/${encodeURIComponent(p?.workflowId ?? '')}`;
        break;
      case 'gallery.post':
        pathname = `/gallery/posts/${encodeURIComponent(p?.postId ?? '')}`;
        break;
      case 'gallery.author':
        pathname = `/gallery/authors/${encodeURIComponent(p?.authorId ?? '')}`;
        break;
      case 'gallery.dm':
        pathname = `/gallery/messages/${encodeURIComponent(p?.authorId ?? '')}`;
        break;
      default:
        pathname = '/';
    }
    const search = target.query ? serializeQuery(target.query) : '';
    const hash = target.hash ? (target.hash.charCodeAt(0) === 35 ? target.hash : `#${target.hash}`) : '';
    return `${pathname}${search}${hash}`;
  }

  resolveLegacyHash(hash: string): string | null {
    const raw = hash.startsWith('#') ? hash.slice(1) : hash;
    if (!raw) return null;

    const cut = raw.indexOf('/');
    const head = cut < 0 ? raw : raw.slice(0, cut);
    const rest = cut < 0 ? '' : raw.slice(cut + 1);

    if (head === 'workflow') {
      const id = rest ? decodeSegment(rest) : '';
      return id ? `/workflows/${encodeURIComponent(id)}` : '/';
    }
    if (head === 'gallery') return resolveLegacyGallery(rest);
    if (head === 'settings' && rest) return `/settings/${encodeURIComponent(decodeSegment(rest))}`;
    if (LEGACY_TOP_VIEWS.has(head)) return head === 'home' ? '/' : `/${head}`;
    return null;
  }
}

export function createRouter(adapter?: RouterAdapter): AppRouter {
  return new HybridRouter(
    adapter ?? (typeof window !== 'undefined' ? new HistoryAdapter() : new HashOrMemoryAdapter()),
  );
}

export { HashOrMemoryAdapter } from './router-adapters';
export type {
  AppRouter,
  ParsedRoute,
  RouteKind,
  RouterAdapter,
  RouterLocation,
  RouteTarget,
} from './router-contract';
