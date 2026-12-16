import { describe, expect, it } from 'vitest';
import type { FrontendReader } from './frontend/reader.ts';
import { instanceOf } from './http.ts';
import { createComfyHttp } from './index.ts';
import { runOf } from './run-of.test-support.ts';

function never(): never {
  throw new Error('preset');
}

/** 테스트용 웹소켓: 어댑터가 단 핸들러를 직접 부른다. */
class FakeSocket {
  static last: FakeSocket | undefined;
  binaryType = '';
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onopen: (() => void) | null = null;
  readonly url: string;
  constructor(url: string, opens = true) {
    this.url = url;
    FakeSocket.last = this;
    if (opens) queueMicrotask(() => this.onopen?.());
  }
  close() {}
  text(type: string, data: unknown) {
    this.onmessage?.({ data: JSON.stringify({ type, data }) });
  }
  preview(bytes: number[]) {
    const buf = new Uint8Array(8 + bytes.length);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, 1);
    dv.setUint32(4, 1);
    buf.set(bytes, 8);
    this.onmessage?.({ data: buf.buffer });
  }
  bitten(head: object, bytes: number[]) {
    const meta = new TextEncoder().encode(JSON.stringify(head));
    const buf = new Uint8Array(8 + meta.length + bytes.length);
    const dv = new DataView(buf.buffer);
    dv.setUint32(0, 0x42540001);
    dv.setUint32(4, meta.length);
    buf.set(meta, 8);
    buf.set(bytes, 8 + meta.length);
    this.onmessage?.({ data: buf.buffer });
  }
}

type MockRoute = (url: string, init?: RequestInit) => Response | Promise<Response>;

function makeFetch(handler: MockRoute): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(String(input), init));
}

/** [메서드('*'=아무거나), URL 끝, 응답] 표로 고르는 가짜 fetch. 호출은 calls에 남긴다. */
type Route = readonly [string, string, (init?: RequestInit) => Response];
function routeFetch(calls: string[], routes: readonly Route[]): typeof fetch {
  return makeFetch(async (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
    const hit = routes.find(([m, end]) => (m === '*' || m === method) && url.endsWith(end));
    return hit ? hit[2](init) : new Response('unexpected', { status: 500 });
  });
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
          return jsonRes({
            devices: [{ name: 'AMD Radeon RX 7900 XTX', vram_total: 24 * 2 ** 30, vram_free: 6 * 2 ** 30 }],
          });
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
      vram: { used: 18, total: 24 },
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

  it('wf_002_submit_graph_posts_graph_as_is_and_returns_prompt_id', async () => {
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

    const graph = { '10': { class_type: 'SaveImage', inputs: { filename_prefix: 'mine' } } };
    const pid = await engine.submitGraph(graph);

    expect(pid).toBe('pid-123');
    expect(postedBody?.client_id).toMatch(/^bitten-amd-/);
    expect(postedBody?.prompt).toEqual(graph); // WF-002: 사용자 그래프를 그대로 넣는다
  });

  it('gal_001_audio_saveaudio_output_is_result_preview_is_not', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch(() =>
        jsonRes({
          'p-a': {
            status: { status_str: 'success', messages: [] },
            outputs: {
              '7': { audio: [{ filename: 'VoxCPM2_00001.flac', subfolder: 'audio', type: 'output' }] },
              '8': { audio: [{ filename: 'preview.flac', subfolder: '', type: 'temp' }] },
            },
          },
        }),
      ),
    });
    expect((await runOf(engine, 'p-a'))?.images).toEqual([
      { filename: 'VoxCPM2_00001.flac', subfolder: 'audio', type: 'output' },
    ]);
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
                '13': { text: ['워크플로 자체 미리보기'] },
                bitten_prompt_0: { text: ['A woman reading on a mat'] },
              },
            },
          });
        }
        if (url.endsWith('/history/p-err')) {
          return jsonRes({
            'p-err': {
              status: {
                status_str: 'error',
                messages: [
                  ['execution_start', { prompt_id: 'p-err' }],
                  ['execution_error', { node_type: 'UNETLoader', exception_message: 'OOM\n' }],
                ],
              },
              outputs: {},
            },
          });
        }
        return jsonRes({});
      }),
    });

    expect(await runOf(engine, 'p-ok')).toEqual({
      status: 'done',
      progress: 1,
      images: [{ filename: 'out.png', subfolder: 'bitten', type: 'output' }],
      texts: ['A woman reading on a mat'],
    });

    const failed = await runOf(engine, 'p-err');
    expect(failed.status).toBe('failed');
    expect(failed.error).toBe('UNETLoader: OOM');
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

    expect(await runOf(engine, 'p-wait')).toEqual({ status: 'queued', progress: 0, images: [] });
    expect(await runOf(engine, 'p-run')).toEqual({ status: 'running', progress: 0, images: [] });
  });

  it('gen_001_cancel_and_image', async () => {
    const calls: string[] = [];
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: makeFetch((url, init) => {
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        if (url.includes('/view?')) return new Response(pngBytes, { status: 200 });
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
  });

  it('job_002_socket_progress_and_preview_follow_executing_prompt', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      socket: (url) => new FakeSocket(url),
      fetch: makeFetch((url) => {
        if (url.endsWith('/prompt')) return jsonRes({ prompt_id: 'p-1', node_errors: {} });
        if (url.includes('/history/')) return jsonRes({});
        if (url.endsWith('/queue')) return jsonRes({ queue_running: [[0, 'p-1']], queue_pending: [] });
        return jsonRes({});
      }),
    });
    await engine.submitGraph({});
    const ws = FakeSocket.last ?? never();
    expect(ws.url).toMatch(/^ws:\/\/127\.0\.0\.1:18188\/ws\?clientId=bitten-amd-/);

    ws.text('execution_start', { prompt_id: 'p-1' });
    ws.text('progress', { value: 3, max: 8, prompt_id: 'p-1' });
    ws.preview([255, 216, 255]);
    expect(await runOf(engine, 'p-1')).toEqual({ status: 'running', progress: 3 / 8, step: 3, steps: 8, images: [] });
    expect(engine.preview('p-1')).toEqual(new Uint8Array([255, 216, 255]));
    expect(engine.preview('p-other')).toBeUndefined();

    ws.text('executing', { node: null, prompt_id: 'p-1' });
    ws.preview([1]); // 실행 중인 prompt가 없으면 버린다
    expect(engine.preview('p-1')).toEqual(new Uint8Array([255, 216, 255]));
  });
  it('share_008_streamed_output_is_result_not_preview_and_history_is_forgotten', async () => {
    const calls: string[] = [];
    let done = false;
    const engine = createComfyHttp({
      id: 'ws',
      label: 'WS',
      baseUrl: 'http://127.0.0.1:18188',
      socket: (url) => new FakeSocket(url),
      fetch: routeFetch(calls, [
        ['POST', '/prompt', () => jsonRes({ prompt_id: 'p-1', node_errors: {} })],
        ['GET', '/queue', () => jsonRes(done ? {} : { queue_running: [[0, 'p-1']] })],
        ['GET', '/history/p-1', () => jsonRes({ 'p-1': { status: { status_str: 'success' }, outputs: {} } })],
        ['GET', '/object_info/SaveImageWebsocket', () => jsonRes({ SaveImageWebsocket: {} })],
        ['POST', '/history', () => jsonRes({})],
      ]),
    });
    await engine.submitGraph({ '9': { class_type: 'SaveImageWebsocket', inputs: { images: ['3', 0] } } });
    const ws = FakeSocket.last ?? never();
    ws.text('executing', { node: '3', prompt_id: 'p-1' });
    ws.preview([7]);
    ws.text('executing', { node: '9', prompt_id: 'p-1' });
    ws.preview([137, 80]);
    ws.text('executing', { node: null, prompt_id: 'p-1' });
    done = true;
    expect(await runOf(engine, 'p-1')).toEqual({
      status: 'done',
      progress: 1,
      images: [],
      streamed: [new Uint8Array([137, 80])],
    });
    expect(engine.preview('p-1')).toBeUndefined();
    expect(await engine.hasNode?.('SaveImageWebsocket')).toBe(true);
    await engine.forget?.('p-1');
    expect(calls.filter((c) => c.startsWith('POST'))).toEqual([
      'POST http://127.0.0.1:18188/prompt',
      'POST http://127.0.0.1:18188/bitten/purge',
      'POST http://127.0.0.1:18188/history',
    ]);
  });
});

describe('SHARE-008 소리 스트림(ADR-0034)', () => {
  it('share_008_audio_bitten_frame_is_result_and_node_version_is_checked', async () => {
    let done = false;
    const engine = createComfyHttp({
      id: 'ws',
      label: 'WS',
      baseUrl: 'http://127.0.0.1:18188',
      socket: (url) => new FakeSocket(url),
      fetch: routeFetch(
        [],
        [
          ['POST', '/prompt', () => jsonRes({ prompt_id: 'p-1', node_errors: {} })],
          ['GET', '/queue', () => jsonRes(done ? {} : { queue_running: [[0, 'p-1']] })],
          ['GET', '/history/p-1', () => jsonRes({ 'p-1': { status: { status_str: 'success' }, outputs: {} } })],
          [
            'GET',
            '/object_info/BittenStreamOutput',
            () => jsonRes({ BittenStreamOutput: { description: 'x bitten/2' } }),
          ],
        ],
      ),
    });
    await engine.submitGraph({ '9': { class_type: 'BittenStreamOutput', inputs: { audio: ['3', 0] } } });
    const ws = FakeSocket.last ?? never();
    ws.bitten({ prompt_id: 'p-1', node: '7', mime: 'audio/wav' }, [1]);
    ws.bitten({ prompt_id: 'p-1', node: '9', mime: 'audio/wav' }, [82, 73]);
    ws.text('executing', { node: null, prompt_id: 'p-1' });
    done = true;
    expect((await runOf(engine, 'p-1')).streamed).toEqual([new Uint8Array([82, 73])]);
    expect(await engine.hasNode?.('BittenStreamOutput', '2')).toBe(true);
    expect(await engine.hasNode?.('BittenStreamOutput', '1')).toBe(false);
  });
});

describe('SHARE-008 스트림 출력 연결', () => {
  const STREAM = { '9': { class_type: 'SaveImageWebsocket', inputs: { images: ['3', 0] } } };

  it('share_008_streamed_submit_waits_for_socket_or_fails_clearly', async () => {
    const calls: string[] = [];
    const engine = createComfyHttp({
      id: 'ws',
      label: 'WS',
      baseUrl: 'http://127.0.0.1:18188',
      socket: (url) => new FakeSocket(url, false),
      liveOpenTimeoutMs: 10,
      fetch: routeFetch(calls, [['POST', '/prompt', () => jsonRes({ prompt_id: 'p-1', node_errors: {} })]]),
    });
    await expect(engine.submitGraph(STREAM)).rejects.toThrow(/live socket/);
    expect(calls).not.toContain('POST http://127.0.0.1:18188/prompt');
  });

  it('share_008_recaptures_streamed_outputs_from_queue_after_restart', async () => {
    const graph = { '9': { class_type: 'SaveImageWebsocket', inputs: {} } };
    let done = false;
    // 새 프로세스: submitGraph 없이 관측만으로 대기열 그래프에서 결과 노드를 다시 잡는다.
    const engine = createComfyHttp({
      id: 'ws',
      label: 'WS',
      baseUrl: 'http://127.0.0.1:18188',
      socket: (url) => new FakeSocket(url),
      fetch: routeFetch(
        [],
        [
          ['GET', '/queue', () => jsonRes(done ? {} : { queue_running: [[0, 'p-1', graph]] })],
          ['GET', '/history/p-1', () => jsonRes({ 'p-1': { status: { status_str: 'success' }, outputs: {} } })],
        ],
      ),
    });
    await runOf(engine, 'p-1');
    const ws = FakeSocket.last ?? never();
    ws.text('executing', { node: '9', prompt_id: 'p-1' });
    ws.preview([137, 80]);
    ws.text('executing', { node: null, prompt_id: 'p-1' });
    done = true;
    expect((await runOf(engine, 'p-1')).streamed).toEqual([new Uint8Array([137, 80])]);
  });
});

describe('SHARE-008 기록이 웹소켓 결과보다 먼저 보임', () => {
  it('share_008_waits_for_execution_end_frame_before_done', async () => {
    const engine = createComfyHttp({
      id: 'ws',
      label: 'WS',
      baseUrl: 'http://127.0.0.1:18188',
      socket: (url) => new FakeSocket(url),
      fetch: routeFetch(
        [],
        [
          ['POST', '/prompt', () => jsonRes({ prompt_id: 'p-1', node_errors: {} })],
          ['GET', '/queue', () => jsonRes({})],
          ['GET', '/history/p-1', () => jsonRes({ 'p-1': { status: { status_str: 'success' }, outputs: {} } })],
        ],
      ),
    });
    await engine.submitGraph({ '9': { class_type: 'SaveImageWebsocket', inputs: { images: ['3', 0] } } });
    const ws = FakeSocket.last ?? never();
    ws.text('executing', { node: '9', prompt_id: 'p-1' });
    // ComfyUI는 기록을 먼저 쓰고 결과 프레임은 이벤트 루프로 나중에 보낸다.
    expect((await runOf(engine, 'p-1')).status).toBe('running');
    ws.preview([137, 80]);
    ws.text('executing', { node: null, prompt_id: 'p-1' });
    expect(await runOf(engine, 'p-1')).toMatchObject({ status: 'done', streamed: [new Uint8Array([137, 80])] });
  });
});

describe('EDIT-002 입력 이미지', () => {
  it('edit_002_upload_posts_multipart_into_bitten_subfolder', async () => {
    let form: FormData | undefined;
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://e',
      fetch: makeFetch((url, init) => {
        if (url.endsWith('/upload/image')) {
          form = init?.body as FormData;
          return jsonRes({ name: 'u1.png', subfolder: 'bitten', type: 'input' });
        }
        return jsonRes({});
      }),
    });
    expect(await engine.upload(new Uint8Array([1, 2]), 'u1.png')).toBe('bitten/u1.png');
    expect(form?.get('subfolder')).toBe('bitten');
    expect((form?.get('image') as File | undefined)?.name).toBe('u1.png');
  });

  it('wf_002_userdata_workflow_crud_and_409_exists', async () => {
    const calls: string[] = [];
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://127.0.0.1:18188',
      fetch: routeFetch(calls, [
        [
          'GET',
          '/api/userdata?dir=workflows&recurse=true&full_info=true',
          () => new Response('not found', { status: 404 }),
        ],
        ['GET', '/api/userdata/workflows%2Fa.json', () => jsonRes({ nodes: [] })],
        ['*', '/api/userdata/workflows%2Fa.json?overwrite=false', () => new Response('conflict', { status: 409 })],
        [
          '*',
          '/api/userdata/workflows%2Fa.json?overwrite=true',
          (init) => {
            expect(init?.body).toBe('{"nodes":[1]}');
            return jsonRes({});
          },
        ],
        [
          '*',
          '/api/userdata/workflows%2Fa.json/move/workflows%2Fb.json?overwrite=false',
          () => new Response('conflict', { status: 409 }),
        ],
        ['DELETE', '/api/userdata/workflows%2Fa.json', () => new Response(null, { status: 204 })],
      ]),
    });

    expect(await engine.workflowFiles()).toEqual([]);
    expect(await engine.readWorkflow('a.json')).toEqual({ nodes: [] });
    await expect(engine.writeWorkflow('a.json', { nodes: [1] }, false)).rejects.toThrow('exists');
    await engine.writeWorkflow('a.json', { nodes: [1] }, true);
    await expect(engine.moveWorkflow('a.json', 'b.json')).rejects.toThrow('exists');
    await engine.removeWorkflow('a.json');
    expect(calls.length).toBe(6);
  });

  const INFO = {
    SaveImage: { input: { required: { filename_prefix: ['STRING', {}], mode: [['a', 'b'], {}] } }, output: [] },
  };
  const PROMPT = { '1': { class_type: 'SaveImage', inputs: { filename_prefix: 'x', mode: 'a' } } };
  const engineWith = (read: FrontendReader['read']) => {
    let infoCalls = 0;
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://e/',
      fetch: makeFetch((url) => {
        if (!url.endsWith('/object_info')) return new Response('not found', { status: 404 });
        infoCalls++;
        return jsonRes(INFO);
      }),
      reader: { read, close: async () => undefined },
    });
    return { engine, infoCalls: () => infoCalls };
  };

  it('wf_002_API 형식은 브라우저 없이 그대로 두고 선택지만 붙인다', async () => {
    const { engine } = engineWith(async () => Promise.reject(new Error('불러선 안 됨')));
    expect(await engine.interpret(PROMPT)).toMatchObject({ prompt: PROMPT, choices: { '1.mode': ['a', 'b'] } });
  });

  it('wf_002_UI 형식은 ComfyUI 화면에 묻고 노드 정의는 잠깐 기억한다', async () => {
    const asked: unknown[] = [];
    const { engine, infoCalls } = engineWith(async (req) => {
      asked.push(req);
      return { prompt: PROMPT, notes: [], widgets: {}, shape: [], special: [] };
    });
    const ui = { nodes: [], links: [] };
    expect(await engine.interpret(ui, { '1.mode': 'b' })).toMatchObject({ choices: { '1.mode': ['a', 'b'] } });
    await engine.interpret(ui);
    expect(asked[0]).toMatchObject({ url: 'http://e', workflow: ui, values: { '1.mode': 'b' } });
    expect(infoCalls()).toBe(1);
  });
});

describe('HOST-003 모델 폴더 및 경로 정규화', () => {
  it('host_003_folder_paths_parses_both_shapes', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://e',
      fetch: makeFetch((url) => {
        if (url.endsWith('/internal/folder_paths')) {
          return jsonRes({
            diffusion_models: ['/m/diffusion_models'],
            loras: [['/m/loras', '/m/loras2'], ['.safetensors']],
          });
        }
        return jsonRes({}, 404);
      }),
    });
    expect(await engine.folderPaths()).toEqual({
      diffusion_models: ['/m/diffusion_models'],
      loras: ['/m/loras', '/m/loras2'],
    });

    const failing = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://e',
      fetch: makeFetch(() => jsonRes({ error: 'down' }, 500)),
    });
    await expect(failing.folderPaths()).rejects.toThrow('HTTP 500 /internal/folder_paths');
  });

  it('host_003_model_files: 종류 폴더 기준 상대 이름만 받고, 밖으로 나가는 이름은 버린다', async () => {
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://e',
      fetch: makeFetch((url) =>
        url.endsWith('/models/loras')
          ? jsonRes([
              'a.safetensors',
              'sub/b.safetensors',
              '../x.safetensors',
              '/etc/passwd',
              'C:\\w.ckpt',
              'a//b.pt',
              7,
            ])
          : jsonRes({}, 404),
      ),
    });
    expect(await engine.modelFiles('loras')).toEqual(['a.safetensors', 'sub/b.safetensors']);
    await expect(engine.modelFiles('nope')).rejects.toThrow('HTTP 404');
  });

  it('host_003_folder_paths_rejects_untrusted_entries', async () => {
    const many = Array.from({ length: 500 }, (_, i) => `/m/${i}`);
    const engine = createComfyHttp({
      id: 'e',
      label: 'E',
      baseUrl: 'http://e',
      fetch: makeFetch(() =>
        jsonRes({ loras: ['../etc', 'rel/x', 'C:\\Models\\loras', 'a\0b', 42], checkpoints: many }),
      ),
    });
    const out = await engine.folderPaths();
    expect(out.loras).toEqual(['C:/Models/loras']);
    expect(Object.values(out).flat().length).toBeLessThanOrEqual(128);
  });

  it('host_003_list_inputs_normalizes_windows_separators', async () => {
    const engine = createComfyHttp({
      id: 'win',
      label: 'Win',
      baseUrl: 'http://e',
      fetch: makeFetch((url) =>
        url.endsWith('/object_info/LoadImage')
          ? jsonRes({ LoadImage: { input: { required: { image: [['bitten\\a.png']] } } } })
          : jsonRes({}),
      ),
    });
    expect(await engine.listInputs()).toEqual(['bitten/a.png']);
  });

  it('folderPaths_passes_abort_signal_timeout', async () => {
    let seenSignal: AbortSignal | null | undefined;
    const engine = createComfyHttp({
      id: 'amd',
      label: 'AMD',
      baseUrl: 'http://e',
      fetch: (async (_url, init) => {
        seenSignal = init?.signal;
        return jsonRes({ loras: ['/m/loras'] });
      }) as typeof fetch,
    });
    await engine.folderPaths();
    expect(seenSignal).toBeInstanceOf(AbortSignal);
  });

  it('loaderFiles_handles_comfyui_v3_combo_format', async () => {
    const engine = createComfyHttp({
      id: 'v3',
      label: 'V3',
      baseUrl: 'http://e',
      fetch: makeFetch((url) =>
        url.endsWith('/object_info/LoadImage')
          ? jsonRes({ LoadImage: { input: { required: { image: ['COMBO', { options: ['a.png'] }] } } } })
          : jsonRes({}),
      ),
    });
    expect(await engine.listInputs()).toEqual(['a.png']);
  });
});

describe('job_001 reconcile observations', () => {
  const at = (fetch: typeof globalThis.fetch) =>
    createComfyHttp({ id: 'amd', label: 'AMD', baseUrl: 'http://127.0.0.1:18188', fetch });

  it('job_001_observe_reads_queue_once_and_history_only_for_finished', async () => {
    const calls: string[] = [];
    const engine = at(
      makeFetch((url) => {
        calls.push(url.replace('http://127.0.0.1:18188', ''));
        if (url.endsWith('/queue')) return jsonRes({ queue_running: [[0, 'p-run']], queue_pending: [[1, 'p-wait']] });
        if (url.endsWith('/history/p-ok'))
          return jsonRes({ 'p-ok': { status: { status_str: 'success' }, outputs: {} } });
        return jsonRes({});
      }),
    );

    const seen = await engine.observe(['p-wait', 'p-run', 'p-ok', 'p-gone']);

    expect(seen.get('p-wait')?.status).toBe('queued');
    expect(seen.get('p-run')?.status).toBe('running');
    expect(seen.get('p-ok')?.status).toBe('done');
    expect(seen.has('p-gone')).toBe(false); // 기록에도 대기열에도 없으면 '실행 중'이 아니라 모른다
    expect(calls.filter((c) => c === '/queue')).toHaveLength(1);
    expect(calls.filter((c) => c.startsWith('/history/')).sort()).toEqual(['/history/p-gone', '/history/p-ok']);
  });

  it('job_001_cancel_throws_when_engine_refuses_and_interrupts_only_its_prompt', async () => {
    await expect(at(makeFetch(() => jsonRes({}, 500))).cancel('p-1')).rejects.toThrow('HTTP 500 /queue');

    const bodies: string[] = [];
    const engine = at(
      makeFetch((url, init) => {
        if (url.endsWith('/interrupt')) bodies.push(String(init?.body));
        if (url.endsWith('/queue') && !init?.method) return jsonRes({ queue_running: [[0, 'p-1']] });
        return jsonRes({});
      }),
    );
    await engine.cancel('p-1');
    expect(bodies).toEqual([JSON.stringify({ prompt_id: 'p-1' })]);
  });
});

describe('host_004 인스턴스 지문', () => {
  const stats = (argv: string[], free: number) => ({
    system: { os: 'posix', ram_total: 64, comfyui_version: '0.3', argv },
    devices: [{ name: 'gpu', index: 0, vram_total: 24, vram_free: free }],
  });

  it('host_004_instance_ignores_volatile_fields_and_splits_by_argv', () => {
    expect(instanceOf(stats(['main.py', '--port', '8188'], 1))).toBe(
      instanceOf(stats(['main.py', '--port', '8188'], 9)),
    );
    expect(instanceOf(stats(['main.py', '--port', '8188'], 1))).not.toBe(
      instanceOf(stats(['main.py', '--port', '8189'], 1)),
    );
    expect(instanceOf({})).toBeUndefined();
  });
});

it('wf_002_node_info_is_retried_after_failure', async () => {
  let up = false;
  const engine = createComfyHttp({
    id: 'a',
    label: 'A',
    baseUrl: 'http://127.0.0.1:18188',
    reader: {
      read: async () => ({ prompt: {}, notes: [], widgets: {}, shape: [], special: [] }),
      close: async () => undefined,
    },
    fetch: (async () => {
      if (!up) throw new Error('ECONNREFUSED');
      return new Response('{}');
    }) as typeof fetch,
  });
  const wf = { nodes: [], links: [] };
  await expect(engine.interpret(wf)).rejects.toThrow('ECONNREFUSED');
  up = true;
  await expect(engine.interpret(wf)).resolves.toMatchObject({ prompt: {} });
});
