import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { start, stopNetworkListeners } from './connection';
import { state } from './state';

describe('connection network listeners', () => {
  beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
    state.offline = false;
    state.offlineReason = '';
    state.loaded = false;
    vi.spyOn(api, 'health').mockResolvedValue({ ok: true } as never);
    vi.spyOn(api, 'jobs').mockResolvedValue([]);
    vi.spyOn(api, 'assets').mockResolvedValue([]);
  });

  afterEach(() => {
    stopNetworkListeners();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('host_001_offline_banner_immediate: switches state.offline immediately on window offline event without waiting for polling', async () => {
    await start();
    expect(state.offline).toBe(false);

    window.dispatchEvent(new Event('offline'));

    expect(state.offline).toBe(true);
    expect(state.offlineReason.length).toBeGreaterThan(0);
  });

  it('host_001_reconnect_auto_clear: triggers immediate refresh on window online event and clears offline state', async () => {
    await start();
    window.dispatchEvent(new Event('offline'));
    expect(state.offline).toBe(true);

    const healthSpy = vi.spyOn(api, 'health').mockResolvedValue({ ok: true } as never);
    window.dispatchEvent(new Event('online'));

    await vi.waitFor(() => {
      expect(healthSpy).toHaveBeenCalled();
      expect(state.offline).toBe(false);
    });
    expect(state.offlineReason).toBe('');
  });
});
