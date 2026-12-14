// JOB-002: ComfyUI 웹소켓에서 단계 진행과 잠재 미리보기를 모은다.
// 끊겨도 상태 판정은 HTTP(history·queue)가 맡으므로, 여기는 있으면 좋은 정보만 갖는다.
// SHARE-008 1: 예외로 SaveImageWebsocket 결과는 여기로만 온다(디스크에 없음). capture한 노드의 그림은 미리보기가 아니라 결과다.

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
  /** 결과로 받을 노드 id(capture). */
  outputs?: ReadonlySet<string>;
  streamed?: Uint8Array[];
  /** 이 작업의 실행 끝 메시지를 받았다(결과 프레임은 그보다 먼저 온다). */
  ended?: boolean;
}

const PREVIEW_IMAGE = 1;
const PREVIEW_WITH_METADATA = 4;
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
  // 메시지 종류별 처리 표(Command). 모르는 종류는 무시.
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

  function onBinary(buf: ArrayBuffer) {
    const dv = new DataView(buf);
    const kind = dv.getUint32(0);
    if (kind === PREVIEW_IMAGE && executing) {
      const e = entry(executing);
      const image = new Uint8Array(buf.slice(8));
      if (node && e.outputs?.has(node)) e.streamed = [...(e.streamed ?? []), image];
      else e.preview = image;
    } else if (kind === PREVIEW_WITH_METADATA) {
      const len = dv.getUint32(4);
      const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))) as { prompt_id?: string };
      const pid = meta.prompt_id ?? executing;
      if (pid) entry(pid).preview = new Uint8Array(buf.slice(8 + len));
    }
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
        // 형식이 다른 메시지는 무시한다(진행 정보는 보조 신호).
      }
    };
    socket.onerror = () => socket?.close();
    socket.onclose = () => {
      socket = null;
      open = false;
      clear();
      // 지수 백오프로 다시 붙는다. 프로세스 종료를 막지 않는다.
      setTimeout(connect, backoff).unref?.();
      backoff = Math.min(MAX_BACKOFF, backoff * 2);
    };
  }

  /** SHARE-008: 스트림 결과는 연결 전에 보내면 사라지므로, 열릴 때까지 기다린다. 시간 안에 못 열면 던진다. */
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
    /** 이 작업에서 nodeIds가 보내는 그림을 결과로 모은다. */
    capture(id: string, nodeIds: readonly string[]): void {
      if (nodeIds.length) entry(id).outputs = new Set(nodeIds);
    },
    captured: (id: string) => jobs.get(id)?.outputs !== undefined,
    ended: (id: string) => jobs.get(id)?.ended === true,
    streamed: (id: string) => jobs.get(id)?.streamed,
    forget: (id: string) => void jobs.delete(id),
  };
}
