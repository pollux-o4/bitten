import type { AssetDto, JobDto, WorkflowOptionDto } from '@bitten/contracts';

// WF-002
export interface RunTurn {
  job: string;
  asset: string;
  prompt: string;
  at: number;
  values: Readonly<Record<string, unknown>>;
}

const HISTORY_LIMIT = 8;

// CUS-001
export function runHistory(
  jobs: readonly JobDto[],
  assets: readonly AssetDto[],
  workflow: string,
  limit = HISTORY_LIMIT,
): RunTurn[] {
  const byId = new Map(assets.map((a) => [a.id, a]));
  return jobs
    .filter((j) => j.workflow === workflow && !j.custom && j.status === 'done')
    .flatMap((j) => {
      const a = j.assetIds.map((id) => byId.get(id)).find(Boolean);
      return a ? [{ job: j.id, asset: a.id, prompt: a.prompt, at: j.createdAt, values: j.values ?? {} }] : [];
    })
    .sort((x, y) => y.at - x.at)
    .slice(0, limit);
}

const NOTE_MAX = 2;

export function turnNote(
  values: Readonly<Record<string, unknown>>,
  options: readonly Pick<WorkflowOptionDto, 'key' | 'input' | 'role'>[],
): string {
  const byKey = new Map(options.map((o) => [o.key, o]));
  const parts = Object.entries(values).flatMap(([k, v]) => {
    const o = byKey.get(k);
    if (!o || o.role === 'prompt' || o.role === 'image' || typeof v === 'object') return [];
    return [`${o.input} ${String(v)}`];
  });
  const more = parts.length - NOTE_MAX;
  return [...parts.slice(0, NOTE_MAX), ...(more > 0 ? [`+${more}`] : [])].join(' · ');
}
