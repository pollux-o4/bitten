import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { backTo, drillInto, useRouteItem } from './nav';

interface FakeHistory {
  state: unknown;
  pushState: ReturnType<typeof vi.fn>;
  replaceState: ReturnType<typeof vi.fn>;
  back: ReturnType<typeof vi.fn>;
}

let fakeHistory: FakeHistory;
let dispatchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fakeHistory = {
    state: null,
    pushState: vi.fn((state: unknown) => {
      fakeHistory.state = state;
    }),
    replaceState: vi.fn((state: unknown) => {
      fakeHistory.state = state;
    }),
    back: vi.fn(),
  };
  dispatchSpy = vi.fn();
  vi.stubGlobal('history', fakeHistory);
  vi.stubGlobal('dispatchEvent', dispatchSpy);
  vi.stubGlobal(
    'PopStateEvent',
    class PopStateEvent extends Event {
      constructor(type: string) {
        super(type);
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('nav_001_drill_and_route_item', () => {
  it('nav_001_drillInto_and_backTo_history_behavior', () => {
    // Direct open (no drill mark) replaces state to parent
    backTo('workflow');
    expect(fakeHistory.back).not.toHaveBeenCalled();
    expect(fakeHistory.replaceState).toHaveBeenCalledWith(null, '', '/workflows');
    expect(dispatchSpy).toHaveBeenCalledTimes(1);

    // drillInto pushes state with mark; backTo then calls history.back()
    drillInto('settings/engine');
    expect(fakeHistory.pushState).toHaveBeenCalledWith({ 'bitten-drill': true }, '', '/settings/engine');
    backTo('settings');
    expect(fakeHistory.back).toHaveBeenCalledTimes(1);
  });

  it('nav_001_useRouteItem_maps_gallery_workflow_and_settings_targets', () => {
    const scope = effectScope();
    scope.run(() => {
      const gallery = useRouteItem('gallery');
      gallery.open('activity');
      gallery.replace('dm');
      expect(gallery.item.value).toBe('dm');

      gallery.replace('dm/alice');
      expect(gallery.item.value).toBe('dm/alice');

      gallery.replace('@bob');
      expect(gallery.item.value).toBe('@bob');

      gallery.replace('post-42');
      expect(gallery.item.value).toBe('post-42');

      gallery.replace('activity');
      expect(gallery.item.value).toBe('activity');

      const wf = useRouteItem('workflow');
      expect(wf.item.value).toBe('');
      wf.replace('wf-9');
      expect(wf.item.value).toBe('wf-9');
      wf.close();
    });
    scope.stop();
  });
});
