// CUS-001: 커스텀 저장(만들기·고치기·지우기). 실행은 workflow-run이 맡는다.
import { randomUUID } from 'node:crypto';
import type { CreateCustomDto, CustomDto, PatchCustomDto } from '@bitten/contracts';
import { mainPromptKeys } from '@bitten/domain';
import type { EngineSource } from './engine-registry.ts';
import { HttpError } from './errors.ts';
import type { Store } from './store.ts';
import { parseWorkflowId } from './workflow-files.ts';
import { type Loaded, loadPrompt } from './workflow-prompt.ts';
import { getWorkflowDetail } from './workflows.ts';

interface Deps {
  engines: EngineSource;
  store: Store;
  now: () => number;
  random: () => number;
}

/** 키가 그래프 옵션인지 확인한다(CUS-001: 없는 키는 저장 전에 막는다). */
function checkKeys({ options, skipped }: Loaded, keys: readonly string[]): void {
  const known = new Set(options.map((o) => o.key));
  const bad = keys.filter((k) => !known.has(k) && !skipped(k));
  if (bad.length) throw new HttpError(400, `unknown option: ${bad.join(', ')}`, 'request.invalid');
}

export async function createCustom(deps: Deps, dto: CreateCustomDto): Promise<CustomDto> {
  const { engine, path } = parseWorkflowId(deps.engines, dto.workflow);
  const loaded = await loadPrompt(deps.store, engine, path, dto.workflow);
  // CUS-001: 홈은 고른 칸만 그린다. 처음 올릴 때는 주 프롬프트 한 칸을 골라 둔다(최소 입력으로 바로 만들기).
  const exposed = dto.exposed ?? mainPromptKeys((await getWorkflowDetail(deps, dto.workflow, {})).options);
  checkKeys(loaded, exposed);
  const c: CustomDto = {
    id: randomUUID(),
    name: dto.name,
    workflow: dto.workflow,
    exposed,
    values: {},
    createdAt: deps.now(),
  };
  deps.store.customs.save(c);
  return c;
}

export function getCustom(store: Store, id: string): CustomDto {
  const c = store.customs.get(id);
  if (!c) throw new HttpError(404, `custom not found: ${id}`, 'workflow.notFound');
  return c;
}

export async function patchCustom(
  deps: Pick<Deps, 'engines' | 'store'>,
  id: string,
  dto: PatchCustomDto,
): Promise<CustomDto> {
  const c = getCustom(deps.store, id);
  const { engine, path } = parseWorkflowId(deps.engines, c.workflow);
  const loaded = await loadPrompt(deps.store, engine, path, c.workflow, { ...c.values, ...dto.values });
  if (dto.exposed) checkKeys(loaded, dto.exposed);
  // SHARE-001 6: 친구 칸은 방장 칸의 부분집합. 밖의 키는 저장 전에 막는다.
  const exposed = dto.exposed ?? c.exposed;
  const outside = (dto.memberExposed ?? []).filter((k) => !exposed.includes(k));
  if (outside.length) throw new HttpError(400, `not exposed: ${outside.join(', ')}`, 'request.invalid');
  if (dto.values)
    checkKeys(
      loaded,
      Object.keys(dto.values).filter((k) => k in loaded.values),
    );
  const next: CustomDto = {
    ...c,
    ...(dto.name ? { name: dto.name } : {}),
    ...(dto.exposed ? { exposed: dto.exposed } : {}),
    ...(dto.memberExposed ? { memberExposed: dto.memberExposed } : {}),
    ...(dto.values ? { values: { ...c.values, ...dto.values } } : {}),
  };
  deps.store.customs.save(next);
  return next;
}

export function removeCustom(store: Store, id: string): void {
  getCustom(store, id);
  store.customs.remove(id);
}
