// ComfyUI로 가는 요청의 한 길: 주소·시간 제한·오류 문구.
/** 엔진이 응답하지 않을 때 조정 루프가 멈추지 않도록 모든 요청에 거는 기본 시간 제한. */
const REQUEST_TIMEOUT_MS = 30_000;

export interface ComfyClient {
  readonly base: string;
  /** 응답 그대로. 상태 코드를 직접 판단할 때 쓴다. */
  request(path: string, init?: RequestInit): Promise<Response>;
  /** 2xx가 아니면 던진다. */
  ok(path: string, init?: RequestInit): Promise<Response>;
  json<T>(path: string, signal?: AbortSignal): Promise<T>;
  post(path: string, body: unknown): Promise<Response>;
}

export const jsonBody = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/** 오류 문구에는 물음표 앞 경로만 싣는다. */
export const httpError = (res: Response, path: string) => new Error(`HTTP ${res.status} ${path.split('?')[0]}`);

export function createClient(baseUrl: string, fetchFn: typeof fetch = globalThis.fetch): ComfyClient {
  const base = baseUrl.replace(/\/+$/, '');
  const request = (path: string, init?: RequestInit) =>
    fetchFn(`${base}${path}`, { ...init, signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  const ok = async (path: string, init?: RequestInit) => {
    const res = await request(path, init);
    if (!res.ok) throw httpError(res, path);
    return res;
  };
  return {
    base,
    request,
    ok,
    json: async <T>(path: string, signal?: AbortSignal) =>
      (await (await ok(path, signal ? { signal } : undefined)).json()) as T,
    post: (path, body) => ok(path, jsonBody(body)),
  };
}
