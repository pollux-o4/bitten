import { describe, expect, it } from 'vitest';
import { createRouter, HashOrMemoryAdapter } from './router';

describe('HybridRouter invariants', () => {
  it('uses replaceState for setQuery and pushState for navigate', () => {
    const adapter = new HashOrMemoryAdapter('/gallery?sort=recent#invite=abc');
    const router = createRouter(adapter);

    router.setQuery({ tab: 'saved' });
    expect(router.current().query).toEqual({ sort: 'recent', tab: 'saved' });
    expect(router.current().hash).toBe('invite=abc');

    adapter.back();
    expect(router.current().query).toEqual({ sort: 'recent', tab: 'saved' });

    router.navigate({ kind: 'gallery.post', params: { postId: 'p1' } });
    expect(router.current().kind).toBe('gallery.post');
    router.back();
    expect(router.current().kind).toBe('gallery');
  });

  it('falls back safely to home on unknown paths and malformed encoding', () => {
    const router = createRouter(new HashOrMemoryAdapter('/'));
    expect(router.parse('/unknown/path').kind).toBe('home');
    expect(router.parse('/gallery/posts/%E0%A4%A')).toMatchObject({ kind: 'gallery.post', params: {} });
  });
});
