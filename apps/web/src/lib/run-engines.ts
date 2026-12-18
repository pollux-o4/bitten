import type { EngineDto } from '@bitten/contracts';

/** HOST-006: 일꾼은 단계 분산 전용이라 실행 엔진 후보·기본 엔진에서 뺀다(자원 표시는 전체 목록 그대로). */
export const runEngines = (engines: readonly EngineDto[]): EngineDto[] => engines.filter((e) => e.role !== 'worker');
