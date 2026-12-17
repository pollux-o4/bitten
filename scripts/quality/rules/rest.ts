// API-001 + NAV-001: HTTP 경로는 자원 중심, 웹 라우팅은 HybridRouter 경유(직접 location.hash 대입 래칫).
import { API } from '../../../packages/contracts/src/paths.ts';
import type { Rule } from '../rule.ts';
import { all, read } from '../source.ts';

/** 1: 외부 프로토콜이 이름을 정한 경로. */
const PROTOCOL: ReadonlySet<string> = new Set(['/mcp']);
/** 2: 자원 조각(kebab, 파일이면 확장자) 또는 매개변수. */
const SEGMENT = /^(?::[A-Za-z]\w*|[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+)?)$/;
/** 3: 조각으로 쓰면 안 되는 동사. 하이픈 조각은 첫 낱말로 본다(reset-pin → reset). */
const VERBS: ReadonlySet<string> = new Set([
  'arrange',
  'cancel',
  'check',
  'create',
  'delete',
  'discover',
  'download',
  'duplicate',
  'empty',
  'export',
  'get',
  'import',
  'join',
  'kick',
  'leave',
  'lock',
  'login',
  'logout',
  'pause',
  'probe',
  'purge',
  'register',
  'remove',
  'reset',
  'restore',
  'resume',
  'run',
  'setup',
  'start',
  'stop',
  'sync',
  'unlock',
  'unvault',
  'update',
  'vault',
]);

export interface RestIssues {
  verbs: { path: string; verb: string }[];
  shape: string[];
}

/** 경로 목록을 재는 순수 함수(O(경로 × 조각)). */
export function restIssues(paths: readonly string[]): RestIssues {
  const out: RestIssues = { verbs: [], shape: [] };
  for (const path of paths) {
    if (PROTOCOL.has(path)) continue;
    const parts = path.split('/').slice(1);
    if (parts[0] !== 'api' || !parts.slice(1).every((p) => SEGMENT.test(p))) {
      out.shape.push(path);
      continue;
    }
    // 자원 이름 'vault'는 비밀 폴더 자원 자체(`/api/vault`)일 때는 명사다: 첫 자원 조각은 동사로 보지 않는다.
    for (const p of parts.slice(2)) {
      const word = p.split('-')[0] ?? p;
      if (VERBS.has(word)) out.verbs.push({ path, verb: word });
    }
  }
  return out;
}

const HASH_ASSIGN = /\blocation\.hash\s*=(?!=)/;

function countHashAssigns(): string[] {
  const hits: string[] = [];
  for (const file of all()) {
    if (!file.startsWith('apps/web/src/')) continue;
    if (!(file.endsWith('.ts') || file.endsWith('.vue'))) continue;
    if (file.endsWith('.test.ts') || file.endsWith('router-adapters.ts')) continue;
    if (HASH_ASSIGN.test(read(file))) hits.push(file);
  }
  return hits;
}

export const rest: Rule = {
  name: 'rest',
  spec: 'API-001',
  measure: () => {
    const { verbs, shape } = restIssues(Object.values(API));
    const hashHits = countHashAssigns();
    return {
      errors: shape.map((p) => `자원 이름(소문자·숫자·하이픈) 또는 :매개변수가 아닌 조각: ${p}`),
      counts: { verbSegments: verbs.length, hashAssign: hashHits.length },
      notes: [
        ...verbs.map((v) => `동사 조각 ${v.verb}: ${v.path}`),
        ...hashHits.map((f) => `직접 location.hash 대입(HybridRouter 사용): ${f}`),
      ],
    };
  },
};
