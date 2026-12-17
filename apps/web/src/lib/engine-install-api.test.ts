import { API } from '@bitten/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { engineInstallApi } from './engine-install-api';

describe('engineInstallApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('host_005_install_ui_plan_fetches_gpu_and_source', async () => {
    const payload = {
      gpu: { vendor: 'nvidia', vramGiB: 12, route: 'win-nvidia-portable' }, // cfg-001-ok
      source: { url: 'https://example.invalid/comfy.zip', sha256: 'abc', bytes: 1000, license: 'GPL-3.0' },
    };
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response(JSON.stringify(payload), { status: 200, headers: { 'content-type': 'application/json' } }),
      );

    const res = await engineInstallApi.plan();
    expect(res).toEqual(payload);
    expect(spy).toHaveBeenCalledWith(API.engineInstallPlan, expect.objectContaining({ method: 'GET' }));
  });

  it('host_005_install_ui_start_and_status_flow', async () => {
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ state: 'running', step: 'consent' }), {
          status: 202,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ state: 'done', step: 'done', result: { ok: true } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );

    const started = await engineInstallApi.start('/tmp/comfy', true);
    const done = await engineInstallApi.status();
    expect(started).toEqual({ state: 'running', step: 'consent' });
    expect(done).toEqual({ state: 'done', step: 'done', result: { ok: true } });
    expect(spy).toHaveBeenNthCalledWith(
      1,
      API.engineInstalls,
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ consent: true, dir: '/tmp/comfy' }) }),
    );
    expect(spy).toHaveBeenNthCalledWith(2, API.engineInstalls, expect.objectContaining({ method: 'GET' }));
  });
});
