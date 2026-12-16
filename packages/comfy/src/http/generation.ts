// ADR-0009: 엔진 화면 쪽 판(확장 JS·번역). 노드 정의가 같아도 이것이 바뀌면 읽기 결과와 번역을 다시 만든다.
import type { ComfyClient } from './client.ts';

/** 같은 판을 다시 묻지 않는 간격. 워크플로를 연달아 열 때 확장 수백 개를 매번 묻지 않게. */
const THROTTLE_MS = 15_000;

interface Options {
  readonly throttleMs?: number;
  readonly now?: () => number;
}

async function hash(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes.subarray(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 확장 파일마다 ETag(없으면 Last-Modified). 본문은 받지 않는다. */
async function extensionTags(client: ComfyClient): Promise<unknown> {
  const files = await client.json<unknown>('/extensions').catch(() => undefined);
  if (!Array.isArray(files)) return files;
  return Promise.all(
    files.map(async (f) => {
      if (typeof f !== 'string') return null;
      const res = await client.request(f, { method: 'HEAD' }).catch(() => undefined);
      return [f, res?.headers.get('etag') ?? res?.headers.get('last-modified') ?? null];
    }),
  );
}

/** 엔진 화면 판을 돌려주는 함수를 만든다. 실패한 조회는 빈 값으로 셈한다(엔진이 잠깐 꺼져도 막히지 않게). */
export function createGeneration(client: ComfyClient, opts: Options = {}): () => Promise<string> {
  const throttleMs = opts.throttleMs ?? THROTTLE_MS;
  const now = opts.now ?? Date.now;
  let known: { at: number; value: Promise<string> } | undefined;
  return () => {
    if (known && now() - known.at < throttleMs) return known.value;
    const value = Promise.all([extensionTags(client), client.json<unknown>('/i18n').catch(() => undefined)]).then(
      (parts) => hash(JSON.stringify(parts)),
    );
    known = { at: now(), value };
    value.catch(() => {
      if (known?.value === value) known = undefined;
    });
    return value;
  };
}
