// WF-002 · CUS-001: 에이전트용 CLI. 화면과 같은 host API만 부른다(ADR-0003). 결과는 JSON 한 덩어리로 stdout에.
// 사용: pnpm bitten <명령> — `pnpm bitten help`
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { API, apiPath } from '@bitten/contracts';

const HELP = `bitten <명령> [인자]   (host: BITTEN_URL, 기본 http://127.0.0.1:7860)
  workflow list
  workflow import <api.json> [--name 이름]
  workflow show <id>
  workflow set <id> [--name 이름] [--set 키=값 ...]
  workflow run <id> [--set 키=값 ...] [--image 키=파일] [--count n]
  workflow rm <id>
  custom list
  custom add <workflowId> --name 이름 [--expose 키,키]
  custom set <id> [--name 이름] [--expose 키,키] [--set 키=값 ...]
  custom run <id> [--set 키=값 ...] [--image 키=파일] [--count n]
  custom rm <id>
키는 "<노드 id>.<입력>" (workflow show의 options[].key). 값은 JSON으로 읽고, 실패하면 문자열.`;

type Fetch = typeof fetch;

const parseValue = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

function pairs(list: string[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const item of list ?? []) {
    const eq = item.indexOf('=');
    if (eq < 1) throw new Error(`키=값 형식이 아니다: ${item}`);
    out[item.slice(0, eq)] = item.slice(eq + 1);
  }
  return out;
}

export async function runCli(argv: string[], deps: { fetch: Fetch; base: string }): Promise<unknown> {
  const { values: o, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      expose: { type: 'string' },
      set: { type: 'string', multiple: true },
      image: { type: 'string', multiple: true },
      count: { type: 'string' },
    },
  });
  const [scope, cmd, arg] = positionals;
  const call = async (method: string, path: string, body?: unknown, raw?: Uint8Array) => {
    const res = await deps.fetch(`${deps.base}${path}`, {
      method,
      headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json' },
      ...(raw ? { body: raw as Uint8Array<ArrayBuffer> } : body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (res.status === 204) return { ok: true };
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status} ${path}`);
    return json;
  };
  const need = (v: string | undefined, what: string) => {
    if (!v) throw new Error(`${what}가 필요하다\n${HELP}`);
    return v;
  };
  const sets = () => Object.fromEntries(Object.entries(pairs(o.set)).map(([k, v]) => [k, parseValue(v)]));
  const runBody = async () => {
    const values: Record<string, unknown> = sets();
    for (const [key, file] of Object.entries(pairs(o.image))) {
      const up = (await call('POST', API.uploads, undefined, new Uint8Array(await readFile(file)))) as { id: string };
      values[key] = { upload: up.id };
    }
    return { values, ...(o.count ? { count: Number(o.count) } : {}) };
  };
  const expose = o.expose
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const base = scope === 'workflow' ? API.workflows : API.customs;

  switch (`${scope} ${cmd}`) {
    case 'workflow list':
    case 'custom list':
      return call('GET', base);
    case 'workflow show':
      return call('GET', `${base}/${encodeURIComponent(need(arg, 'id'))}`);
    case 'workflow import': {
      const file = need(arg, '파일');
      const bytes = new Uint8Array(await readFile(file));
      return call('POST', `${API.workflowImport}?name=${encodeURIComponent(basename(file))}`, undefined, bytes);
    }
    case 'workflow set':
      return call('PATCH', `${base}/${encodeURIComponent(need(arg, 'id'))}`, {
        name: need(o.name, '--name'),
      });
    case 'custom add':
      return call('POST', base, {
        workflow: need(arg, 'workflowId'),
        name: need(o.name, '--name'),
        exposed: expose ?? [],
      });
    case 'custom set':
      return call('PATCH', `${base}/${need(arg, 'id')}`, {
        ...(o.name ? { name: o.name } : {}),
        ...(expose ? { exposed: expose } : {}),
        ...(o.set ? { values: sets() } : {}),
      });
    case 'workflow run':
      return call('POST', apiPath(API.workflowRun, { workflowId: need(arg, 'id') }), await runBody());
    case 'custom run':
      return call('POST', apiPath(API.customRun, { id: need(arg, 'id') }), await runBody());
    case 'workflow rm':
      return call('DELETE', `${base}/${encodeURIComponent(need(arg, 'id'))}`);
    case 'custom rm':
      return call('DELETE', `${base}/${need(arg, 'id')}`);
    default:
      return HELP;
  }
}

if (import.meta.main) {
  const base = (process.env.BITTEN_URL ?? 'http://127.0.0.1:7860').replace(/\/$/, '');
  try {
    const out = await runCli(process.argv.slice(2), { fetch, base });
    process.stdout.write(typeof out === 'string' ? `${out}\n` : `${JSON.stringify(out, null, 2)}\n`);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
