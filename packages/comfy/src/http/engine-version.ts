// ADR-0009 · WF-002: 엔진 하나의 판(노드 정의 + 화면 판)을 계산·기억하는 유일한 곳. 워크플로 읽기와 번역이 같은 판을 받는다.
import type { ObjectInfo } from '../object-info.ts';
import type { ComfyClient } from './client.ts';

/** 화면 판을 다시 묻지 않는 간격. 워크플로를 연달아 열 때 확장 수백 개를 매번 묻지 않게. */
const SCREEN_MS = 15_000;
/** 노드 정의를 다시 묻는 간격: /object_info는 ComfyUI의 전체 자산 스캔을 유발한다. */
const INFO_MS = 10 * 60_000;

export interface Definitions {
  readonly info: ObjectInfo;
  /** 노드 정의 + 화면 판 + 엔진·프론트엔드 버전. 읽기 결과 저장소의 키. */
  readonly version: string;
  /** 화면 판(확장 JS·번역). */
  readonly screen: string;
}

export interface EngineVersion {
  /** 화면 판. 실패한 조회는 빈 값으로 셈한다(엔진이 잠깐 꺼져도 막히지 않게). */
  screen(): Promise<string>;
  /** 노드 정의와 판. 10분 stale-while-revalidate, 화면 판이 바뀌면 기다려서 새로 읽는다. */
  definitions(): Promise<Definitions>;
}

interface Options {
  readonly screenMs?: number;
  readonly infoMs?: number;
  readonly now?: () => number;
}

async function hash(text: string, size: number): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes.subarray(0, size)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 파일 목록 선택지는 뺀다: 모델·입력 이미지가 늘 때마다 다시 읽지 않게(해석 결과와 무관). */
const withoutLists = (key: string, value: unknown) =>
  (key === '0' || key === 'options') && Array.isArray(value) && value.every((x) => typeof x !== 'object') ? [] : value;

export function nodesVersion(info: ObjectInfo, extra: readonly unknown[]): Promise<string> {
  // 이름 순서는 해석에 쓰이므로(위젯 자리) 이름만 담긴 input_order·output은 남긴다.
  const defs = Object.entries(info).map(([type, d]) => [
    type,
    JSON.stringify(d.input, withoutLists),
    d.input_order,
    d.output,
  ]);
  return hash(JSON.stringify(defs) + JSON.stringify(extra), 16);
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

export function createEngineVersion(client: ComfyClient, opts: Options = {}): EngineVersion {
  const screenMs = opts.screenMs ?? SCREEN_MS;
  const infoMs = opts.infoMs ?? INFO_MS;
  const now = opts.now ?? (() => Date.now());

  let screenKnown: { at: number; value: Promise<string> } | undefined;
  function screen(): Promise<string> {
    if (screenKnown && now() - screenKnown.at < screenMs) return screenKnown.value;
    const value = Promise.all([extensionTags(client), client.json<unknown>('/i18n').catch(() => undefined)]).then(
      (parts) => hash(JSON.stringify(parts), 12),
    );
    screenKnown = { at: now(), value };
    value.catch(() => {
      if (screenKnown?.value === value) screenKnown = undefined;
    });
    return value;
  }

  let known: { at: number; value: Definitions } | undefined;
  let loading: Promise<Definitions> | undefined;
  /** 한 번에 하나만 묻는다. 실패는 기억하지 않는다. */
  function refresh(): Promise<Definitions> {
    loading ??= Promise.all([
      client.json<ObjectInfo>('/object_info'),
      screen().catch(() => ''),
      client.json<{ system?: Record<string, unknown> }>('/system_stats').catch(() => undefined),
    ])
      .then(async ([info, scr, stats]) => {
        const extra = [scr, stats?.system?.comfyui_version, stats?.system?.required_frontend_version];
        const value = { info, screen: scr, version: await nodesVersion(info, extra) };
        known = { at: now(), value };
        return value;
      })
      .finally(() => {
        loading = undefined;
      });
    return loading;
  }

  async function definitions(): Promise<Definitions> {
    if (!known) return refresh();
    const had = known;
    if (now() - had.at >= infoMs) refresh().catch(() => undefined);
    const current = await screen().catch(() => had.value.screen);
    return current === had.value.screen ? had.value : refresh();
  }

  return { screen, definitions };
}
