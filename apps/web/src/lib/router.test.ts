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

  it('wf_002_legacy_workflow_hash_opens_the_workflow_list', () => {
    const router = createRouter(new HashOrMemoryAdapter('/'));
    expect(router.resolveLegacyHash('#workflow')).toBe('/workflows');
    expect(router.parse('/workflows')).toMatchObject({ kind: 'workflow', view: 'workflow', params: {} });
    expect(router.serialize({ kind: 'workflow' })).toBe('/workflows');
  });

  it('wf_002_legacy_hash_after_boot_is_moved_to_its_path', () => {
    const adapter = new HashOrMemoryAdapter('/');
    const router = createRouter(adapter);
    const seen: string[] = [];
    router.subscribe((r) => seen.push(r.kind));
    adapter.push('#settings/engine');
    expect(adapter.read()).toMatchObject({ pathname: '/settings/engine', hash: '' });
    adapter.push('#gallery');
    expect(router.current().kind).toBe('gallery');
    expect(seen).toEqual(['settings', 'gallery']);
  });
});
