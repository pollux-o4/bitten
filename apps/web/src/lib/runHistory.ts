import type { AssetDto, JobDto, WorkflowOptionDto } from '@bitten/contracts';

/** WF-002 실행 기록 한 줄: 결과 그림 하나와 그때 보낸 값. */
export interface RunTurn {
  job: string;
  asset: string;
  prompt: string;
  at: number;
  values: Readonly<Record<string, unknown>>;
}

/** 기록에 보일 최대 수(작은 화면에서 한 번 펼쳐 훑을 만큼). */
export const HISTORY_LIMIT = 8;

/**
 * 이 워크플로를 워크플로 탭에서 돌려 끝난 작업만, 최근 것부터. 결과 그림이 지워진 작업은 뺀다. O(j + a).
 * 커스텀 실행은 커스텀이 값을 가지므로 넣지 않는다(CUS-001).
 */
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

/** 한 줄 요약에 보일 칸 수. 넘으면 「+N」. */
const NOTE_MAX = 2;

/**
 * 기록 줄을 서로 구분할 짧은 요약: 그림 이름(프롬프트)·입력 그림 밖에서 바꾼 칸을 「입력 이름 값」으로. 객체 안 칸·사라진 칸은 뺀다. O(k).
 */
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
