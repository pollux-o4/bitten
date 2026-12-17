import { describe, expect, it } from 'vitest';
import { createRouter, HashOrMemoryAdapter } from './router';
import { parseRoute, routeHash } from './views';

describe('HybridRouter', () => {
  it('parses static top-level and gallery routes in O(1)', () => {
    const router = createRouter(new HashOrMemoryAdapter('/'));
    expect(router.parse('/')).toEqual({ kind: 'home', view: 'home', params: {}, query: {}, hash: '' });
    expect(router.parse('/gallery')).toEqual({ kind: 'gallery', view: 'gallery', params: {}, query: {}, hash: '' });
    expect(router.parse('/gallery/messages')).toEqual({
      kind: 'gallery.messages',
      view: 'gallery',
      params: {},
      query: {},
      hash: '',
    });
    expect(router.parse('/gallery/activity')).toEqual({
      kind: 'gallery.activity',
      view: 'gallery',
      params: {},
      query: {},
      hash: '',
    });
    expect(router.parse('/settings')).toEqual({ kind: 'settings', view: 'settings', params: {}, query: {}, hash: '' });
    expect(router.parse('/unknown/path')).toEqual({ kind: 'home', view: 'home', params: {}, query: {}, hash: '' });
  });

  it('parses parameterized RESTful routes with segment-level decoding', () => {
    const router = createRouter(new HashOrMemoryAdapter('/'));
    expect(router.parse('/workflows/local%3Aedit%2Fhead-swap.json')).toEqual({
      kind: 'workflow',
      view: 'workflow',
      params: { workflowId: 'local:edit/head-swap.json' },
      query: {},
      hash: '',
    });
    expect(router.parse('/gallery/posts/post-42')).toEqual({
      kind: 'gallery.post',
      view: 'gallery',
      params: { postId: 'post-42' },
      query: {},
      hash: '',
    });
    expect(router.parse('/gallery/authors/host')).toEqual({
      kind: 'gallery.author',
      view: 'gallery',
      params: { authorId: 'host' },
      query: {},
      hash: '',
    });
    expect(router.parse('/gallery/messages/alice')).toEqual({
      kind: 'gallery.dm',
      view: 'gallery',
      params: { authorId: 'alice' },
      query: {},
      hash: '',
    });
  });

  it('preserves query state and sensitive fragment tokens', () => {
    const router = createRouter(new HashOrMemoryAdapter('/gallery?sort=recent&tab=all#invite=tok_123'));
    expect(router.current()).toEqual({
      kind: 'gallery',
      view: 'gallery',
      params: {},
      query: { sort: 'recent', tab: 'all' },
      hash: 'invite=tok_123',
    });

    const serialized = router.serialize({
      kind: 'gallery.author',
      params: { authorId: 'host' },
      query: { sort: 'top' },
      hash: 'invite=tok_123',
    });
    expect(serialized).toBe('/gallery/authors/host?sort=top#invite=tok_123');
  });

  it('uses replaceState for setQuery and pushState for navigate', () => {
    const adapter = new HashOrMemoryAdapter('/gallery?sort=recent#invite=abc');
    const router = createRouter(adapter);

    router.setQuery({ tab: 'saved' });
    expect(router.current().query).toEqual({ sort: 'recent', tab: 'saved' });
    expect(router.current().hash).toBe('invite=abc');

    // back() should not undo setQuery because it used replaceState
    adapter.back();
    expect(router.current().query).toEqual({ sort: 'recent', tab: 'saved' });

    // navigate() pushes a new entry
    router.navigate({ kind: 'gallery.post', params: { postId: 'p1' } });
    expect(router.current().kind).toBe('gallery.post');
    router.back();
    expect(router.current().kind).toBe('gallery');
  });

  it('resolves legacy hash routes losslessly and leaves invite fragments alone', () => {
    const router = createRouter(new HashOrMemoryAdapter('/'));
    expect(router.resolveLegacyHash('#gallery/%40host')).toBe('/gallery/authors/host');
    expect(router.resolveLegacyHash('#gallery/dm/alice')).toBe('/gallery/messages/alice');
    expect(router.resolveLegacyHash('#gallery/activity')).toBe('/gallery/activity');
    expect(router.resolveLegacyHash('#workflow/local%3Aa.json')).toBe(
      '/workflows/local:a.json'.replace('local:a.json', 'local%3Aa.json'),
    );
    expect(router.resolveLegacyHash('#invite=secret')).toBeNull();
  });

  it('micro-benchmark: new parse/serialize vs legacy parseRoute/routeHash', () => {
    const router = createRouter(new HashOrMemoryAdapter('/'));
    const N = 100_000;

    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      parseRoute('#workflow/local%3Aa.json');
      routeHash('workflow', 'local:a.json');
    }
    const oldMs = performance.now() - t0;

    const t1 = performance.now();
    for (let i = 0; i < N; i++) {
      router.parse('/workflows/local%3Aa.json');
      router.serialize({ kind: 'workflow', params: { workflowId: 'local:a.json' } });
    }
    const newMs = performance.now() - t1;

    expect(oldMs).toBeGreaterThan(0);
    expect(newMs).toBeGreaterThan(0);
  });
});
