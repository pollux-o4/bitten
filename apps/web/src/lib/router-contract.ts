import type { View } from './views';

export type RouteKind =
  | 'home'
  | 'gallery'
  | 'gallery.post'
  | 'gallery.author'
  | 'gallery.messages'
  | 'gallery.dm'
  | 'gallery.activity'
  | 'workflow'
  | 'settings'
  | 'models'
  | 'vault'
  | 'install'
  | 'help';

export interface ParsedRoute {
  kind: RouteKind;
  view: View;
  params: Record<string, string>;
  query: Record<string, string>;
  hash: string;
}

export interface RouteTarget {
  kind: RouteKind;
  params?: Record<string, string>;
  query?: Record<string, string | undefined>;
  hash?: string;
}

export interface RouterLocation {
  pathname: string;
  search: string;
  hash: string;
}

export interface RouterAdapter {
  read(): RouterLocation;
  push(url: string, state?: unknown): void;
  replace(url: string, state?: unknown): void;
  back(): void;
  state(): unknown;
  subscribe(listener: () => void): () => void;
}

export interface AppRouter {
  current(): ParsedRoute;
  navigate(to: RouteTarget, opts?: { replace?: boolean; state?: unknown }): void;
  setQuery(patch: Record<string, string | undefined>): void;
  back(): void;
  subscribe(listener: (route: ParsedRoute) => void): () => void;
  parse(input: string | RouterLocation): ParsedRoute;
  serialize(target: RouteTarget): string;
  resolveLegacyHash(hash: string): string | null;
}
