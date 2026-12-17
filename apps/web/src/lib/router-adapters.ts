import type { RouterAdapter, RouterLocation } from './router-contract';

/** Split a relative URL string into pathname, search, and hash without `new URL()` allocation. */
function splitUrl(url: string): RouterLocation {
  const hashIdx = url.indexOf('#');
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const beforeHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const searchIdx = beforeHash.indexOf('?');
  const search = searchIdx >= 0 ? beforeHash.slice(searchIdx) : '';
  const rawPath = searchIdx >= 0 ? beforeHash.slice(0, searchIdx) : beforeHash;
  const pathname = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return { pathname, search, hash };
}

/** Production adapter backed by `window.history` and `window.location`. */
export class HistoryAdapter implements RouterAdapter {
  private readonly listeners = new Set<() => void>();

  read(): RouterLocation {
    return {
      pathname: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash,
    };
  }

  push(url: string, state: unknown = null): void {
    window.history.pushState(state, '', url);
    this.notify();
  }

  replace(url: string, state: unknown = null): void {
    window.history.replaceState(state, '', url);
    this.notify();
  }

  back(): void {
    window.history.back();
  }

  state(): unknown {
    return window.history.state;
  }

  subscribe(listener: () => void): () => void {
    if (this.listeners.size === 0) {
      window.addEventListener('popstate', this.onBrowserNav);
      window.addEventListener('hashchange', this.onBrowserNav);
    }
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        window.removeEventListener('popstate', this.onBrowserNav);
        window.removeEventListener('hashchange', this.onBrowserNav);
      }
    };
  }

  private readonly onBrowserNav = (): void => {
    this.notify();
  };

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

interface MemoryEntry {
  location: RouterLocation;
  state: unknown;
}

/** In-memory adapter for Storybook and unit tests (no browser history side effects). */
export class HashOrMemoryAdapter implements RouterAdapter {
  private readonly stack: MemoryEntry[];
  private index = 0;
  private readonly listeners = new Set<() => void>();

  constructor(initialUrl = '/') {
    this.stack = [{ location: splitUrl(initialUrl), state: null }];
  }

  read(): RouterLocation {
    return this.stack[this.index]?.location ?? { pathname: '/', search: '', hash: '' };
  }

  push(url: string, state: unknown = null): void {
    this.stack.length = this.index + 1;
    this.stack.push({ location: splitUrl(url), state });
    this.index = this.stack.length - 1;
    this.notify();
  }

  replace(url: string, state: unknown = null): void {
    this.stack[this.index] = { location: splitUrl(url), state };
    this.notify();
  }

  back(): void {
    if (this.index > 0) {
      this.index -= 1;
      this.notify();
    }
  }

  state(): unknown {
    return this.stack[this.index]?.state ?? null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
