import { describe, expect, it } from 'vitest';
import { effectScope } from 'vue';
import { useStackRoute } from './stackRoute';

describe('gal_001_stack_route', () => {
  it('gal_001_useStackRoute_opens_and_closes_gallery_targets', () => {
    const scope = effectScope();
    const r = scope.run(() => useStackRoute());
    if (!r) throw new Error('expected stack route');

    expect(r.key.value).toBe('');

    // Close when not pushed replaces to gallery
    r.close();

    // Open all target kinds and close via pushed back()
    r.open('activity');
    r.open('dm');
    r.open('dm/alice');
    r.open('@bob');
    r.open('post-1');
    r.close();

    scope.stop();
  });
});
