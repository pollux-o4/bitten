interface SocketLike {
  binaryType: string;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  onopen?: (() => void) | null;
  close(): void;
}
export type SocketFactory = (url: string) => SocketLike;

interface Live {
  step: number;
  steps: number;
  preview?: Uint8Array;
  outputs?: ReadonlySet<string>;
  streamed?: Uint8Array[];
  ended?: boolean;
}

const PREVIEW_IMAGE = 1;
const PREVIEW_WITH_METADATA = 4;
// ADR-0034 bitten 출력 노드(packages/comfy/nodes/bitten_output)
const BITTEN_FRAME = 0x42540001;
const MAX_BACKOFF = 30_000;

const defaultSocket: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike;

export function createLiveFeed(url: string, make: SocketFactory = defaultSocket) {
  const jobs = new Map<string, Live>();
  let executing: string | null = null;
  let node: string | null = null;
  let socket: SocketLike | null = null;
  let open = false;
  let waiters: Array<() => void> = [];
  let backoff = 1000;

  const entry = (id: string) => {
    const e = jobs.get(id) ?? { step: 0, steps: 0 };
    jobs.set(id, e);
    return e;
  };

  type Msg = { pid: string | null; d: Record<string, unknown> };
  const clear = () => {
    executing = null;
    node = null;
  };
  const end = ({ pid }: Msg) => {
    if (pid) entry(pid).ended = true;
    clear();
  };
  const textHandlers: Record<string, (m: Msg) => void> = {
    execution_start: ({ pid }) => {
      executing = pid;
    },
    executing: ({ pid, d }) => {
      if (d.node === null && pid) entry(pid).ended = true;
      executing = d.node === null ? null : (pid ?? executing);
      node = typeof d.node === 'string' ? d.node : null;
    },
    progress: ({ pid, d }) => {
      if (pid) Object.assign(entry(pid), { step: Number(d.value), steps: Number(d.max) });
    },
    execution_error: (m) => end(m),
    execution_interrupted: (m) => end(m),
  };

  function onText(raw: string) {
    const msg = JSON.parse(raw) as { type?: string; data?: Record<string, unknown> };
    const d = msg.data ?? {};
    const pid = typeof d.prompt_id === 'string' ? d.prompt_id : null;
    if (msg.type && Object.hasOwn(textHandlers, msg.type)) textHandlers[msg.type]?.({ pid, d });
  }

  function onRawPreview(buf: ArrayBuffer) {
    if (!executing) return;
    const e = entry(executing);
    const image = new Uint8Array(buf.slice(8));
    if (node && e.outputs?.has(node)) e.streamed = [...(e.streamed ?? []), image];
    else e.preview = image;
  }

  /** 머리 길이 + JSON 머리 + 본문 프레임(미리보기 메타데이터 · bitten 결과). */
  function onFramed(buf: ArrayBuffer, result: boolean) {
    const len = new DataView(buf).getUint32(4);
    const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))) as {
      prompt_id?: string;
      node?: string;
    };
    const pid = meta.prompt_id ?? executing;
    if (!pid) return;
    const e = entry(pid);
    const body = new Uint8Array(buf.slice(8 + len));
    if (!result) e.preview = body;
    else if (meta.node && e.outputs?.has(meta.node)) e.streamed = [...(e.streamed ?? []), body];
  }

  function onBinary(buf: ArrayBuffer) {
    const kind = new DataView(buf).getUint32(0);
    if (kind === PREVIEW_IMAGE) onRawPreview(buf);
    else if (kind === PREVIEW_WITH_METADATA || kind === BITTEN_FRAME) onFramed(buf, kind === BITTEN_FRAME);
  }

  function connect() {
    if (socket) return;
    try {
      socket = make(url);
    } catch {
      return;
    }
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => {
      open = true;
      for (const w of waiters) w();
      waiters = [];
    };
    socket.onmessage = (e) => {
      backoff = 1000;
      try {
        if (typeof e.data === 'string') onText(e.data);
        else if (e.data instanceof ArrayBuffer) onBinary(e.data);
      } catch {
        // 진행 정보는 보조 신호이므로 알 수 없는 형식은 무시
      }
    };
    socket.onerror = () => socket?.close();
    socket.onclose = () => {
      socket = null;
      open = false;
      clear();
      // 프로세스 종료를 막지 않도록 unref
      setTimeout(connect, backoff).unref?.();
      backoff = Math.min(MAX_BACKOFF, backoff * 2);
    };
  }

  // SHARE-008: 스트림 결과는 연결 전에 보내면 유실되므로 오픈 대기
  function ready(timeoutMs: number): Promise<void> {
    connect();
    if (open) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters = waiters.filter((w) => w !== done);
        reject(new Error(`live socket not open within ${timeoutMs}ms`));
      }, timeoutMs);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      waiters.push(done);
    });
  }

  return {
    connect,
    ready,
    progress(id: string): { step: number; steps: number } | undefined {
      const e = jobs.get(id);
      return e && e.steps > 0 ? { step: e.step, steps: e.steps } : undefined;
    },
    preview: (id: string) => jobs.get(id)?.preview,
    capture(id: string, nodeIds: readonly string[]): void {
      if (nodeIds.length) entry(id).outputs = new Set(nodeIds);
    },
    captured: (id: string) => jobs.get(id)?.outputs !== undefined,
    ended: (id: string) => jobs.get(id)?.ended === true,
    streamed: (id: string) => jobs.get(id)?.streamed,
    forget: (id: string) => void jobs.delete(id),
  };
}
