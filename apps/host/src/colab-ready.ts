// HOST-006: Colab 기동 마무리(engine → template → models → pair). 화면과 같은 host API만(ADR-0003).
import type { HealthDto, ModelDownloadState, OfficialWorkflowDto, RemoteDto } from '@bitten/contracts';
import { API, apiPath } from '@bitten/contracts';

type Call = (method: string, path: string, body?: unknown) => Promise<unknown>;

export interface ColabReadyDeps {
  call: Call;
  sleep: (ms: number) => Promise<void>;
  log: (line: string) => void;
  now: () => number;
}

export interface ColabReadyOptions {
  engine: string;
  template: string;
  timeoutMs?: number;
  pollMs?: number;
}

type ColabStage = 'engine' | 'template' | 'models' | 'pair';
export type ColabReady =
  | { ok: true; link: string; workflow: string }
  | { ok: false; stage: ColabStage; reason: string };

const DEFAULT_TIMEOUT_MS = 30 * 60_000;
const DEFAULT_POLL_MS = 2_000;

/** 폰이 여는 방장 연결 링크. 키는 # 뒤에만(RELAY-001 9) — web pairUrl과 같은 모양. */
const colabPairLink = (code: string, relay: { url: string; key: string }) =>
  `${relay.url}/#pair/${code}&k=${relay.key}`;

const fileOf = (template: string) => (template.endsWith('.json') ? template : `${template}.json`);

type Fail = Extract<ColabReady, { ok: false }>;
const fail = (stage: ColabStage, reason: string): Fail => ({ ok: false, stage, reason });
type Model = OfficialWorkflowDto['models'][number];

interface Run {
  deps: ColabReadyDeps;
  opts: ColabReadyOptions;
  poll: number;
  late: () => boolean;
}

async function waitEngine({ deps, opts, poll, late }: Run): Promise<Fail | undefined> {
  for (;;) {
    const health = (await deps.call('GET', API.health).catch(() => undefined)) as HealthDto | undefined;
    if (health?.engines.find((e) => e.id === opts.engine)?.state === 'up') return undefined;
    if (late()) return fail('engine', `engine not up: ${opts.engine}`);
    await deps.sleep(poll);
  }
}

async function syncTemplate({ deps, opts }: Run, file: string): Promise<OfficialWorkflowDto | Fail> {
  const official = (await deps.call('GET', apiPath(API.official, { id: opts.engine }))) as OfficialWorkflowDto[];
  const entry = official.find((w) => w.path === file);
  if (!entry) return fail('template', `template not found: ${file}`);
  await deps.call('POST', apiPath(API.officialSync, { id: opts.engine }), { paths: [file] });
  return entry;
}

function settle(states: ModelDownloadState[], engine: string, wanted: Set<string>, log: (l: string) => void) {
  for (const s of states) {
    const key = `${s.directory}/${s.name}`;
    if (s.engine !== engine || !wanted.has(key)) continue;
    if (s.status === 'failed') return s.name;
    if (s.status === 'done') {
      wanted.delete(key);
      log(`model ready: ${s.name}`);
    }
  }
  return undefined;
}

async function fetchModels({ deps, opts, poll, late }: Run, models: Model[]): Promise<Fail | undefined> {
  const missing = models.filter((m) => !m.present);
  const noUrl = missing.find((m) => !m.url?.startsWith('https://') || !m.directory);
  if (noUrl) return fail('models', `no download url: ${noUrl.name}`);
  for (const m of missing)
    await deps.call('POST', apiPath(API.modelDownload, { id: opts.engine }), {
      name: m.name,
      url: m.url,
      directory: m.directory,
    });
  const wanted = new Set(missing.map((m) => `${m.directory}/${m.name}`));
  while (wanted.size) {
    const states = (await deps.call('GET', API.modelDownloads)) as ModelDownloadState[];
    const failed = settle(states, opts.engine, wanted, deps.log);
    if (failed) return fail('models', `download failed: ${failed}`);
    if (!wanted.size) break;
    if (late()) return fail('models', 'download timeout');
    await deps.sleep(poll);
  }
  return undefined;
}

export async function colabReady(deps: ColabReadyDeps, opts: ColabReadyOptions): Promise<ColabReady> {
  const deadline = deps.now() + (opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const run: Run = { deps, opts, poll: opts.pollMs ?? DEFAULT_POLL_MS, late: () => deps.now() > deadline };

  const down = await waitEngine(run);
  if (down) return down;
  deps.log(`engine up: ${opts.engine}`);

  const file = fileOf(opts.template);
  const entry = await syncTemplate(run, file);
  if ('ok' in entry) return entry;
  deps.log(`template: ${entry.title}`);

  const missing = await fetchModels(run, entry.models);
  if (missing) return missing;

  const remote = (await deps.call('GET', API.remote)) as RemoteDto;
  if (!remote.relay) return fail('pair', 'relay not configured');
  const { code } = (await deps.call('POST', API.ownerPairings, {})) as { code: string };
  return { ok: true, link: colabPairLink(code, remote.relay), workflow: file };
}
