// HOST-004 엔진 등록·수정·삭제·찾기 라우트.

import { randomUUID } from 'node:crypto';
import { API, CreateEngineDto, type EngineConfigDto, PatchEngineDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import type { HostDeps } from '../deps.ts';
import { sameAddress, sameInstance } from '../engine-identity.ts';
import { checkEngineUrl } from '../engine-url.ts';
import { HttpError } from '../errors.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import type { EngineRecord, EngineSpec, Store } from '../store.ts';
import { refreshWorkerTokens } from '../worker-tokens.ts';

function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, '');
}
/** HOST-004: 주소 정책을 통과하고 실제로 ComfyUI가 응답해야 등록한다. 실패하면 저장하지 않는다. */
export async function admitEngine(deps: Required<HostDeps>, cfg: EngineSpec): Promise<ComfyPort> {
  const reason = await checkEngineUrl(cfg.url, { lookup: deps.lookup, selfPort: deps.selfPort() });
  if (reason) throw new HttpError(400, reason, 'request.invalid');
  const urls = deps.store.engines
    .list()
    .filter((e) => e.id !== cfg.id)
    .map((e) => e.url);
  if (sameAddress(cfg.url, urls)) throw new HttpError(409, 'engine already connected', 'engine.duplicate');
  const port = deps.createEngine(cfg);
  const health = await port.health().catch(() => undefined);
  if (health?.state !== 'up') throw new HttpError(422, 'engine unreachable', 'engine.unreachable');
  if (health.instance && (await sameInstance(health.instance, deps.engines.list(), cfg.id))) {
    throw new HttpError(409, 'engine already connected at another address', 'engine.duplicateInstance');
  }
  return port;
}

/** 응답용 설정. 토큰은 싣지 않는다(비밀값). */
function configOf({ id, label, url, role }: EngineSpec): EngineConfigDto {
  return { id, label, url, ...(role === 'worker' ? { role } : {}) };
}

type SpecPatch = { [K in 'label' | 'role' | 'token' | 'endsAt']?: EngineSpec[K] | undefined };

function specOf(base: EngineSpec, dto: SpecPatch, url: string): EngineSpec {
  const role = dto.role ?? base.role;
  const token = dto.token ?? base.token;
  const endsAt = dto.endsAt ?? base.endsAt;
  return {
    id: base.id,
    label: dto.label ?? base.label,
    url,
    ...(role ? { role } : {}),
    ...(token ? { token } : {}),
    ...(endsAt !== undefined ? { endsAt } : {}),
  };
}

function requireEngine(store: Store, id: string): EngineRecord {
  const existing = store.engines.get(id);
  if (!existing) throw new HttpError(404, 'engine gone', 'engine.gone');
  return existing;
}

export async function registerEngine(
  deps: Required<HostDeps>,
  input: { label: string; url: string } & SpecPatch,
): Promise<EngineRecord> {
  const url = normalizeUrl(input.url);
  const id = `eng-${randomUUID().slice(0, 8)}`;
  const spec = specOf({ id, label: input.label, url }, input, url);
  const port = await admitEngine(deps, spec);
  const record: EngineRecord = { ...spec, createdAt: deps.now() };
  deps.store.engines.save(record);
  deps.engines.put(port);
  refreshWorkerTokens(deps);
  return record;
}

export const enginesRoutes: Route[] = [
  // 등록부 순서(라우팅 동률 기준) 그대로. 주소는 저장소가 정본(저장소 밖 엔진은 테스트·가짜 모드뿐).
  route('GET', API.engines, ({ deps }) => ({
    json: deps.engines.list().map((e): EngineConfigDto => {
      const saved = deps.store.engines.get(e.id);
      return saved ? configOf(saved) : { id: e.id, label: e.label, url: '' };
    }),
  })),

  route('GET', API.discover, async ({ deps }) => {
    const known = deps.store.engines.list().map((e) => e.url);
    return { json: await deps.discover(known) };
  }),

  route('POST', API.engines, async ({ deps, plan, req }) => {
    if (deps.engines.list().length > 0) plan.require('multiEngine');
    const dto = parseDto(CreateEngineDto, await readJson(req));
    const record = await registerEngine(deps, dto);
    return { status: 201, json: configOf(record) };
  }),

  route('PATCH', API.engine, async ({ deps, params, req }) => {
    const id = params.id ?? '';
    const existing = requireEngine(deps.store, id);
    const dto = parseDto(PatchEngineDto, await readJson(req));
    const url = dto.url !== undefined ? normalizeUrl(dto.url) : existing.url;
    const spec = specOf(existing, dto, url);
    // 주소·토큰이 바뀔 때만 다시 확인한다(이름·역할만 바꾸는 건 꺼진 엔진에도 허용).
    const recheck = url !== existing.url || spec.token !== existing.token;
    const nextPort = recheck ? await admitEngine(deps, spec) : deps.createEngine(spec);
    deps.store.engines.save({ ...existing, ...spec });
    deps.engines.put(nextPort);
    refreshWorkerTokens(deps);
    return { json: configOf(spec) };
  }),

  route('DELETE', API.engine, ({ deps, params }) => {
    const id = params.id ?? '';
    requireEngine(deps.store, id);
    deps.store.engines.remove(id);
    deps.engines.remove(id);
    refreshWorkerTokens(deps);
    return { status: 204 };
  }),
  route('GET', API.engineInputs, async ({ deps, params }) => {
    const id = params.id ?? '';
    const engine = deps.engines.get(id);
    if (!engine) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    return { status: 200, json: { inputs: await engine.listInputs() } };
  }),
];
