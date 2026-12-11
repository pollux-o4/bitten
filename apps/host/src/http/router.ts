// 라우트 매칭: 등록 순서와 무관하게 결정적이다.
// 색인 `메서드 + 세그먼트 수`로 후보를 좁히고(요청마다 전체 표를 훑지 않음), 후보 안에서는 리터럴 세그먼트가 많은 쪽이 먼저다.
// 파라미터 검증은 이름별 규칙 표(Strategy): 규칙이 거절하면 그 라우트는 맞지 않는다.

import type { Params, Route } from './route.ts';

/** 세그먼트를 검증·복원한다. 맞지 않으면 null. */
type ParamRule = (seg: string) => string | null;

/** 워크플로 id(`<engine>:<path>`)는 URL 인코딩된 경로를 복원하되 경로 조작을 차단한다. */
function decodeWorkflowId(seg: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(seg);
  } catch {
    return null;
  }
  if (!decoded || decoded.length > 512 || decoded.includes('\0') || decoded.includes('\\')) return null;
  if (decoded.split('/').some((s) => s === '..' || s === '.')) return null;
  return decoded;
}
const matching =
  (re: RegExp): ParamRule =>
  (seg) =>
    re.test(seg) ? seg : null;

const RULES: Record<string, ParamRule> = {
  workflowId: decodeWorkflowId,
  // 그림 파일 이름: 영숫자·하이픈 + 확장자 하나(경로 구분자·'..' 없음).
  file: matching(/^[\w-]{1,160}\.[a-z]{2,5}$/i),
};
/** 그 밖의 id 파라미터는 영숫자·하이픈만(파일 경로로 쓰이므로 경로 조작 차단). */
const ID_RULE = matching(/^[\w-]{1,64}$/);

type Part = { literal: string } | { param: string; rule: ParamRule };
interface Compiled {
  route: Route;
  parts: Part[];
  literals: number;
}

const compile = (route: Route): Compiled => {
  const parts: Part[] = route.segments.map((s) => {
    if (!s.startsWith(':')) return { literal: s };
    const param = s.slice(1);
    return { param, rule: RULES[param] ?? ID_RULE };
  });
  return { route, parts, literals: parts.filter((p) => 'literal' in p).length };
};

function bind(c: Compiled, segs: readonly string[]): Params | null {
  const params: Params = {};
  for (let i = 0; i < segs.length; i++) {
    const part = c.parts[i];
    const seg = segs[i];
    if (!part || !seg) return null;
    if ('literal' in part) {
      if (part.literal !== seg) return null;
      continue;
    }
    const value = part.rule(seg);
    if (value === null) return null;
    params[part.param] = value;
  }
  return params;
}

export interface Router {
  match(method: string, path: string): { route: Route; params: Params } | null;
}

/** 색인 만들기 O(R log R) · 매칭은 같은 메서드·길이 후보 k개만 O(k·S). */
export function createRouter(routes: readonly Route[]): Router {
  const index = new Map<string, Compiled[]>();
  for (const r of routes) {
    const key = `${r.method} ${r.segments.length}`;
    const list = index.get(key) ?? [];
    list.push(compile(r));
    index.set(key, list);
  }
  for (const list of index.values()) list.sort((a, b) => b.literals - a.literals);
  return {
    match(method, path) {
      const segs = path.split('/').filter(Boolean);
      for (const c of index.get(`${method} ${segs.length}`) ?? []) {
        const params = bind(c, segs);
        if (params) return { route: c.route, params };
      }
      return null;
    },
  };
}
