import type { ComfyPort, RunState } from '@bitten/domain';

/** 테스트용: 작업 하나를 관측한다. 엔진이 모르면 실패. */
export async function runOf(engine: ComfyPort, promptId: string): Promise<RunState> {
  const state = (await engine.observe([promptId])).get(promptId);
  if (!state) throw new Error(`engine does not know ${promptId}`);
  return state;
}
