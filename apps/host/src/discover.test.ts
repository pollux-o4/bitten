import { describe, expect, it } from 'vitest';
import { discoverEngines } from './discover.ts';

describe('HOST-004 discoverEngines', () => {
  it('host_004_discovers_comfyui_on_default_ports_in_order', async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'http://127.0.0.1:8188/system_stats') {
        return new Response(
          JSON.stringify({
            system: { comfyui_version: '0.3.10' },
            devices: [{ name: 'NVIDIA GeForce RTX 4090' }],
          }),
          { status: 200 },
        );
      }
      if (url === 'http://127.0.0.1:8000/system_stats') {
        return new Response(
          JSON.stringify({
            system: { comfyui_version: '0.3.12' },
            devices: [{ name: 'Apple M3 Max' }],
          }),
          { status: 200 },
        );
      }
      return new Response(null, { status: 404 });
    };

    const result = await discoverEngines({ fetch: fakeFetch, known: [] });
    expect(result).toEqual([
      { url: 'http://127.0.0.1:8188', version: '0.3.10', device: 'NVIDIA GeForce RTX 4090' },
      { url: 'http://127.0.0.1:8000', version: '0.3.12', device: 'Apple M3 Max' },
    ]);
  });

  it('host_004_ignores_non_comfyui_json_and_non_200_responses', async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'http://127.0.0.1:8188/system_stats') {
        return new Response(JSON.stringify({ status: 'ok', app: 'other-server' }), { status: 200 });
      }
      return new Response('not found', { status: 404 });
    };

    const result = await discoverEngines({ fetch: fakeFetch, known: [] });
    expect(result).toEqual([]);
  });

  it('host_004_ignores_timeout_and_network_errors', async () => {
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url === 'http://127.0.0.1:8188/system_stats') {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new Error('aborted'));
          });
        });
      }
      throw new Error('ECONNREFUSED');
    };

    const result = await discoverEngines({ fetch: fakeFetch, known: [], timeoutMs: 20 });
    expect(result).toEqual([]);
  });

  it('host_004_excludes_known_urls_including_localhost_and_trailing_slash', async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'http://127.0.0.1:8188/system_stats') {
        return new Response(JSON.stringify({ system: { comfyui_version: '0.3.10' } }), { status: 200 });
      }
      if (url === 'http://127.0.0.1:8000/system_stats') {
        return new Response(JSON.stringify({ system: { comfyui_version: '0.3.12' } }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    };

    const result = await discoverEngines({
      fetch: fakeFetch,
      known: ['http://localhost:8188/'],
    });
    expect(result).toEqual([{ url: 'http://127.0.0.1:8000', version: '0.3.12', device: undefined }]);
  });

  it('host_004_requests_only_default_ports_without_scanning_range', async () => {
    const requestedUrls: string[] = [];
    const fakeFetch: typeof fetch = async (input) => {
      requestedUrls.push(String(input));
      return new Response(null, { status: 404 });
    };

    await discoverEngines({ fetch: fakeFetch, known: [] });
    expect(requestedUrls).toEqual(['http://127.0.0.1:8188/system_stats', 'http://127.0.0.1:8000/system_stats']);
  });

  it('host_004_normalizes_uppercase_scheme_ipv6_loopback_and_unspecified_known_urls', async () => {
    const fakeFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ system: { comfyui_version: '0.3.12' }, devices: [] }), { status: 200 });

    const result = await discoverEngines({
      fetch: fakeFetch,
      known: ['HTTP://[::1]:8188/', 'http://0.0.0.0:8000/'],
    });
    expect(result).toEqual([]);
  });
});
