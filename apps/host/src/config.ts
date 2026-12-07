// HOST-004: 고정 엔진은 환경변수로만 받는다. 기본값에 특정 기기 구성(id·포트)을 두지 않는다.
export interface EngineSpec {
  readonly id: string;
  readonly baseUrl: string;
}

/** `a=http://h:1,b=http://h:2` → [{id,baseUrl}]. 없으면 0대. */
export function engineSpecs(env: Record<string, string | undefined>): EngineSpec[] {
  return (env.BITTEN_ENGINES ?? '')
    .split(',')
    .map((entry) => {
      const eq = entry.indexOf('=');
      if (eq === -1) return null;
      const id = entry.slice(0, eq).trim();
      const baseUrl = entry.slice(eq + 1).trim();
      return id && baseUrl ? { id, baseUrl } : null;
    })
    .filter((spec): spec is EngineSpec => spec !== null);
}
