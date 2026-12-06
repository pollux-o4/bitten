import { describe, expect, it } from 'vitest';
import { createComfyHttp } from './index.ts';

type MockRoute = (url: string, init?: RequestInit) => Response | Promise<Response>;

function makeFetch(handler: MockRoute): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(String(input), init));
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('createComfyHttp', () => {
  it('host_001_health_up_returns_device_and_queue', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch((url) => {
        if (url.endsWith('/system_stats')) {
          return jsonRes({ devices: [{ name: 'AMD Radeon RX 7900 XTX' }] });
        }
        if (url.endsWith('/queue')) {
          return jsonRes({
            queue_running: [['a', 'p1']],
            queue_pending: [
              ['b', 'p2'],
              ['c', 'p3'],
            ],
          });
        }
        return new Response('not found', { status: 404 });
      }),
    });

    expect(await engine.health()).toEqual({
      state: 'up',
      device: 'AMD Radeon RX 7900 XTX',
      queue: 3,
    });
  });

  it('host_001_health_error_returns_down', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch(() => Promise.reject(new Error('ECONNREFUSED'))),
    });

    expect(await engine.health()).toEqual({ state: 'down', queue: 0 });
  });

  it('gen_001_submit_builds_graph_and_returns_prompt_id', async () => {
    let postedBody: Record<string, unknown> | undefined;
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188/',
      fetch: makeFetch(async (url, init) => {
        expect(url).toBe('http://127.0.0.1:18188/prompt');
        expect(init?.method).toBe('POST');
        postedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return jsonRes({ prompt_id: 'pid-123', node_errors: {} });
      }),
    });

    const pid = await engine.submit('z-image-turbo', {
      prompt: 'a cat',
      width: 1344,
      height: 768,
      seed: 42,
      batch: 1,
    });

    expect(pid).toBe('pid-123');
    expect(postedBody?.client_id).toBe('bitten');
    const graph = postedBody?.prompt as Record<string, { inputs: Record<string, unknown> }>;
    expect(graph['5']?.inputs.text).toBe('a cat');
    expect(graph['7']?.inputs).toEqual({ width: 1344, height: 768, batch_size: 1 });
    expect(graph['8']?.inputs.seed).toBe(42);
    expect(graph['10']?.inputs.filename_prefix).toBe('bitten/amd');
  });

  it('gen_001_submit_throws_on_node_errors', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch(() => jsonRes({ error: 'invalid prompt', node_errors: { '5': { errors: ['bad'] } } })),
    });

    await expect(
      engine.submit('z-image-turbo', { prompt: 'x', width: 1024, height: 1024, seed: 1, batch: 1 }),
    ).rejects.toThrow(/invalid prompt/);
  });

  it('gen_001_run_done_and_failed_from_history', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch((url) => {
        if (url.endsWith('/history/p-ok')) {
          return jsonRes({
            'p-ok': {
              status: { status_str: 'success', messages: [] },
              outputs: {
                '10': { images: [{ filename: 'out.png', subfolder: 'bitten', type: 'output' }] },
              },
            },
          });
        }
        if (url.endsWith('/history/p-err')) {
          return jsonRes({
            'p-err': {
              status: { status_str: 'error', messages: [['execution_error', { exception_message: 'OOM' }]] },
              outputs: {},
            },
          });
        }
        return jsonRes({});
      }),
    });

    expect(await engine.run('p-ok')).toEqual({
      status: 'done',
      progress: 1,
      images: [{ filename: 'out.png', subfolder: 'bitten', type: 'output' }],
    });

    const failed = await engine.run('p-err');
    expect(failed.status).toBe('failed');
    expect(failed.error).toContain('OOM');
  });

  it('gen_001_run_queued_and_running_from_queue', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch((url) => {
        if (url.includes('/history/')) return jsonRes({});
        if (url.endsWith('/queue')) {
          return jsonRes({
            queue_running: [[0, 'p-run']],
            queue_pending: [[1, 'p-wait']],
          });
        }
        return jsonRes({});
      }),
    });

    expect(await engine.run('p-wait')).toEqual({ status: 'queued', progress: 0, images: [] });
    expect(await engine.run('p-run')).toEqual({ status: 'running', progress: 0.5, images: [] });
  });

  it('gen_001_cancel_and_image_and_models', async () => {
    const calls: string[] = [];
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch((url, init) => {
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        if (url.includes('/view?')) return new Response(pngBytes, { status: 200 });
        if (url.endsWith('/object_info/UNETLoader')) {
          return jsonRes({
            UNETLoader: {
              input: { required: { unet_name: [['z_image/z_image_turbo_int8_convrot.safetensors']] } },
            },
          });
        }
        if (url.endsWith('/queue') && !init?.method) return jsonRes({ queue_running: [[0, 'p-1']], queue_pending: [] });
        return jsonRes({});
      }),
    });

    await engine.cancel('p-2');
    expect(calls).not.toContain('POST http://127.0.0.1:18188/interrupt'); // 다른 작업은 끊지 않는다
    await engine.cancel('p-1');
    expect(calls).toContain('POST http://127.0.0.1:18188/queue');
    expect(calls).toContain('POST http://127.0.0.1:18188/interrupt');

    const img = await engine.image({ filename: 'a.png', subfolder: 'b', type: 'output' });
    expect(img).toEqual(pngBytes);

    expect(await engine.models()).toEqual(['z-image-turbo']);
  });
});
