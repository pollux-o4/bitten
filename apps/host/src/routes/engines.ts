// HOST-004 엔진 등록·수정·삭제·찾기 라우트.

import { randomUUID } from 'node:crypto';
import { CreateEngineDto, type EngineConfigDto, PatchEngineDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import type { HostDeps } from '../deps.ts';
import { sameAddress, sameInstance } from '../engine-identity.ts';
import { checkEngineUrl } from '../engine-url.ts';
import { parseDto, type Route, readJson, route } from '../http/route.ts';
import { HttpError } from '../jobs.ts';
import type { EngineRecord, Store } from '../store.ts';

function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, '');
}
/** HOST-004: 주소 정책을 통과하고 실제로 ComfyUI가 응답해야 등록한다. 실패하면 저장하지 않는다. */
async function admitEngine(
  deps: Required<HostDeps>,
  cfg: { id: string; label: string; url: string },
): Promise<ComfyPort> {
  const reason = await checkEngineUrl(cfg.url, { lookup: deps.lookup, selfPort: deps.selfPort() });
  if (reason) throw new HttpError(400, reason);
  const urls = [...deps.fixedUrls, ...[...deps.store.engines.list()].filter((e) => e.id !== cfg.id).map((e) => e.url)];
  if (sameAddress(cfg.url, urls)) throw new HttpError(409, '이미 연결된 ComfyUI');
  const port = deps.createEngine(cfg);
  const health = await port.health().catch(() => undefined);
  if (health?.state !== 'up') throw new HttpError(422, 'ComfyUI에 연결할 수 없음 · 주소와 실행 여부 확인 필요');
  if (health.instance && (await sameInstance(health.instance, deps.engines.list(), cfg.id))) {
    throw new HttpError(409, '이미 연결된 ComfyUI(다른 주소로 등록됨)');
  }
  return port;
}

function requireManagedEngine(store: Store, fixedIds: ReadonlySet<string>, id: string): EngineRecord {
  if (fixedIds.has(id)) throw new HttpError(400, 'host가 관리하는 엔진이라 여기서 변경 불가');
  const existing = store.engines.get(id);
  if (!existing) throw new HttpError(404, '이미 없는 엔진 · 화면 새로 고침 필요');
  return existing;
}

export const enginesRoutes: Route[] = [
  route('GET', '/api/engines', ({ deps, fixedEngines, fixedIds }) => {
    const fixed: EngineConfigDto[] = fixedEngines.map((e) => ({
      id: e.id,
      label: e.label,
      url: '',
      managed: false,
    }));
    const managed: EngineConfigDto[] = [...deps.store.engines.list()]
      .reverse()
      .filter((e) => !fixedIds.has(e.id))
      .map((e) => ({ id: e.id, label: e.label, url: e.url, managed: true }));
    return { json: [...fixed, ...managed] };
  }),

  route('GET', '/api/engines/discover', async ({ deps }) => {
    const known = [...deps.fixedUrls, ...[...deps.store.engines.list()].map((e) => e.url)];
    return { json: await deps.discover(known) };
  }),

  route('POST', '/api/engines', async ({ deps, req }) => {
    const dto = parseDto(CreateEngineDto, await readJson(req));
    const url = normalizeUrl(dto.url);
    const id = `eng-${randomUUID().slice(0, 8)}`;
    const port = await admitEngine(deps, { id, label: dto.label, url });
    const record: EngineRecord = { id, label: dto.label, url, createdAt: deps.now() };
    deps.store.engines.save(record);
    deps.engines.put(port);
    const body: EngineConfigDto = { id, label: dto.label, url, managed: true };
    return { status: 201, json: body };
  }),

  route('PATCH', '/api/engines/:id', async ({ deps, fixedIds, params, req }) => {
    const id = params.id ?? '';
    const existing = requireManagedEngine(deps.store, fixedIds, id);
    const dto = parseDto(PatchEngineDto, await readJson(req));
    const label = dto.label ?? existing.label;
    const url = dto.url !== undefined ? normalizeUrl(dto.url) : existing.url;
    // 주소가 바뀔 때만 다시 확인한다(이름만 바꾸는 건 꺼진 엔진에도 허용).
    const nextPort =
      url === existing.url ? deps.createEngine({ id, label, url }) : await admitEngine(deps, { id, label, url });
    deps.store.engines.save({ ...existing, label, url });
    deps.engines.put(nextPort);
    const body: EngineConfigDto = { id, label, url, managed: true };
    return { json: body };
  }),

  route('DELETE', '/api/engines/:id', ({ deps, fixedIds, params }) => {
    const id = params.id ?? '';
    requireManagedEngine(deps.store, fixedIds, id);
    deps.store.engines.remove(id);
    deps.engines.remove(id);
    return { status: 204 };
  }),
  route('GET', '/api/engines/:id/inputs', async ({ deps, params }) => {
    const id = params.id ?? '';
    const engine = deps.engines.get(id);
    if (!engine) throw new HttpError(404, `engine not found: ${id}`, 'request.invalid');
    return { status: 200, json: { inputs: await engine.listInputs() } };
  }),
];
