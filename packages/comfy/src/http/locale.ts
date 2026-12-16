// WF-002
import { runInNewContext } from 'node:vm';
import type { NodeLocale, NodeText } from '@bitten/domain';
import type { ComfyClient } from './client.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const nonEmptyStr = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 ? v : undefined);

/** ComfyUI 프론트엔드 번역 청크(ES 모듈 JS, 순수 데이터)를 빈 컨텍스트에서 평가해 default export 객체를 돌려준다. 실패 시 `{}`. */
function parseNodeDefs(source: string): Record<string, unknown> {
  const exportMatch = source.match(/export\s*\{([^}]*)\}\s*;?\s*$/);
  const exportBody = exportMatch?.[1];
  if (!exportBody) return {};
  const defaultMatch = exportBody.match(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s+as\s+default\b/);
  if (!defaultMatch) return {};
  const ident = defaultMatch[1];
  const body = source.slice(0, exportMatch.index);
  try {
    const result = runInNewContext(`${body}\n;(${ident});`, {}, { timeout: 1000 });
    return isRecord(result) ? result : {};
  } catch {
    return {};
  }
}

function parseInputs(raw: unknown): NodeText['inputs'] {
  if (!isRecord(raw)) return undefined;
  const map: Record<string, { name?: string; hint?: string }> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isRecord(v)) continue;
    const name = nonEmptyStr(v.name);
    const hint = nonEmptyStr(v.tooltip);
    if (name !== undefined || hint !== undefined) {
      map[k] = { ...(name !== undefined ? { name } : {}), ...(hint !== undefined ? { hint } : {}) };
    }
  }
  return Object.keys(map).length > 0 ? map : undefined;
}

function parseOutputs(raw: unknown): NodeText['outputs'] {
  if (!isRecord(raw)) return undefined;
  const map: Record<string, string> = {};
  for (const [idx, v] of Object.entries(raw)) {
    const name = isRecord(v) ? nonEmptyStr(v.name) : undefined;
    if (name !== undefined) map[idx] = name;
  }
  return Object.keys(map).length > 0 ? map : undefined;
}

function parseNodeText(val: unknown): NodeText | undefined {
  if (!isRecord(val)) return undefined;
  const name = nonEmptyStr(val.display_name);
  const desc = nonEmptyStr(val.description);
  const inputs = parseInputs(val.inputs);
  const outputs = parseOutputs(val.outputs);
  if (name === undefined && desc === undefined && inputs === undefined && outputs === undefined) return undefined;
  return {
    ...(name !== undefined ? { name } : {}),
    ...(desc !== undefined ? { desc } : {}),
    ...(inputs !== undefined ? { inputs } : {}),
    ...(outputs !== undefined ? { outputs } : {}),
  };
}

export function toNodeLocale(raw: Record<string, unknown>): NodeLocale['nodes'] {
  const out: Record<string, NodeText> = {};
  for (const [type, val] of Object.entries(raw)) {
    const text = parseNodeText(val);
    if (text) out[type] = text;
  }
  return out;
}

/** i18n 청크에서 `"./<lang>/<part>.json":()=>...import("./<part>-XXXX.js")`의 파일 이름을 찾는다(part: nodeDefs·main). */
function localeChunk(i18nJs: string, lang: string, part = 'nodeDefs'): string | undefined {
  const escaped = lang.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`["'\`]\\./${escaped}/${part}\\.json["'\`][^;{}]*?import\\(["'\`]\\./([^"'\`)]+)["'\`]\\)`);
  return i18nJs.match(re)?.[1];
}

async function fetchText(client: ComfyClient, path: string): Promise<string | undefined> {
  try {
    const res = await client.request(path);
    return res.ok ? await res.text() : undefined;
  } catch {
    return undefined;
  }
}

const NONE: NodeLocale = { nodes: {}, types: {} };

async function findI18n(client: ComfyClient, lang: string): Promise<string | undefined> {
  const html = await fetchText(client, '/');
  const indexPath = html?.match(/assets\/index-[^"'\s>]+\.js/)?.[0];
  const indexJs = indexPath && (await fetchText(client, `/${indexPath}`));
  // i18n 이름의 청크가 여럿일 수 있다: 이 언어의 노드 번역 목록이 든 것을 찾는다.
  for (const file of new Set(indexJs?.match(/i18n-[^"'\s`)]+\.js/g) ?? [])) {
    const js = await fetchText(client, `/assets/${file}`);
    if (js && localeChunk(js, lang)) return js;
  }
  return undefined;
}

async function readChunk(client: ComfyClient, i18nJs: string, lang: string, part: string) {
  const file = localeChunk(i18nJs, lang, part);
  const js = file && (await fetchText(client, `/assets/${file}`));
  return js ? parseNodeDefs(js) : {};
}

async function fetchFrontendLocale(client: ComfyClient, lang: string): Promise<NodeLocale> {
  const i18nJs = await findI18n(client, lang);
  if (!i18nJs) return NONE;
  const [defs, main] = await Promise.all([
    readChunk(client, i18nJs, lang, 'nodeDefs'),
    readChunk(client, i18nJs, lang, 'main'),
  ]);
  const types = isRecord(main.dataTypes)
    ? Object.fromEntries(Object.entries(main.dataTypes).flatMap(([k, v]) => (nonEmptyStr(v) ? [[k, v as string]] : [])))
    : {};
  return { nodes: toNodeLocale(defs), types };
}

async function fetchCustomLocale(client: ComfyClient, lang: string): Promise<NodeLocale['nodes']> {
  try {
    const data = await client.json<Record<string, unknown>>('/i18n');
    const langEntry = isRecord(data) ? data[lang] : undefined;
    const nodeDefs = isRecord(langEntry) ? langEntry.nodeDefs : undefined;
    return isRecord(nodeDefs) ? toNodeLocale(nodeDefs) : {};
  } catch {
    return {};
  }
}

/** ComfyUI 프론트엔드 번역과 `/i18n` 커스텀 노드 번역을 합쳐 돌려주는 로더를 만든다. */
export function createNodeLocale(
  client: ComfyClient,
  generation: () => Promise<string> = async () => '',
): (lang: string) => Promise<NodeLocale> {
  // 엔진 화면 판(확장·번역)이 바뀌면 번역을 다시 읽는다.
  const cache = new Map<string, NodeLocale>();
  return async (lang: string): Promise<NodeLocale> => {
    const key = `${lang}\0${await generation().catch(() => '')}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const [frontend, custom] = await Promise.all([fetchFrontendLocale(client, lang), fetchCustomLocale(client, lang)]);
    const merged: NodeLocale = { nodes: { ...frontend.nodes, ...custom }, types: frontend.types };
    if (Object.keys(merged.nodes).length > 0) {
      for (const k of cache.keys()) if (k.startsWith(`${lang}\0`)) cache.delete(k);
      cache.set(key, merged);
    }
    return merged;
  };
}
