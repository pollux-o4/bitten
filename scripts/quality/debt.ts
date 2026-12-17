// TEST-003 부채 장부: 모든 검사를 한 번에 병렬로 돌려 실패를 한 표로 모으고, 항목마다 증거와 용의 커밋을 붙인다.
// `pnpm debt`(전체) · `pnpm debt --retry`(지난 실패만 다시) · 결과: reports/debt/latest.md
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

type Item = { kind: string; name: string; where: string; first: string; proof?: string };
type Check = { kind: string; cmd: string; parse: (out: string, code: number) => Item[] };

const DIR = 'reports/debt';
const GREEN = `${DIR}/green.json`;
const E2E = 'reports/e2e/last.json';
const UNIT = `${DIR}/vitest.json`;
const retry = process.argv.includes('--retry');
mkdirSync(DIR, { recursive: true });

const sh = (cmd: string, limitS: number) =>
  new Promise<{ out: string; code: number; s: number }>((done) => {
    const t = Date.now();
    const p = spawn('sh', ['-c', `timeout -k 5s ${limitS}s ${cmd}`], { env: { ...process.env, FORCE_COLOR: '0' } });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ out, code: code ?? 1, s: Math.round((Date.now() - t) / 1000) }));
  });
const firstLine = (s: string) =>
  s
    .replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !/^at |^\d+ \|/.test(l))
    ?.slice(0, 160) ?? '';
const lines = (out: string, re: RegExp, kind: string): Item[] =>
  out
    .split('\n')
    .filter((l) => re.test(l))
    .slice(0, 40)
    .map((l) => ({
      kind,
      name: firstLine(l),
      where: l.match(/[\w./-]+\.(ts|vue|css|json):\d+/)?.[0] ?? '',
      first: '',
    }));
// 도구마다 형식이 달라도 오류를 말하는 첫 줄을 고른다.
const SAYS = /error|×|✘|failed|violation|상한|unused|unlisted/i;
const whole = (kind: string) => (out: string, code: number) =>
  code
    ? [
        {
          kind,
          name: `${kind} 실패`,
          where: out.match(/[\w./-]+\.(ts|vue|css|json)(:\d+)?/)?.[0] ?? '',
          first: firstLine(out.split('\n').find((l) => SAYS.test(l) && !/^\[?ELIFECYCLE/.test(l)) ?? out),
        },
      ]
    : [];

const read = <T>(f: string): T | undefined => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined);

type PwSuite = { suites?: PwSuite[]; specs?: { title: string; file: string; line: number; tests: PwTest[] }[] };
type PwTest = {
  projectName: string;
  results: { status: string; error?: { message?: string }; attachments?: { name: string; path?: string }[] }[];
};
function e2eItems(): Item[] {
  const r = read<{ suites: PwSuite[] }>(E2E);
  if (!r)
    return [
      { kind: 'e2e', name: 'e2e 결과 없음', where: E2E, first: '실행이 끝나기 전에 멈춤(서버 기동·전역 시간 초과)' },
    ];
  const items: Item[] = [];
  const walk = (s: PwSuite) => {
    for (const sp of s.specs ?? [])
      for (const t of sp.tests) {
        const last = t.results.at(-1);
        if (!last || last.status === 'passed' || last.status === 'skipped') continue;
        const proof = last.attachments?.find((a) => a.name === 'trace' || a.name === 'error-context')?.path;
        items.push({
          kind: 'e2e',
          name: `[${t.projectName}] ${sp.title}`,
          where: `apps/web/e2e/${sp.file}:${sp.line}`,
          first: firstLine(last.error?.message ?? last.status),
          proof: proof?.replace(`${process.cwd()}/`, ''),
        });
      }
    for (const c of s.suites ?? []) walk(c);
  };
  for (const s of r.suites) walk(s);
  return items;
}
type VtFile = {
  name: string;
  assertionResults: { fullName: string; status: string; failureMessages: string[] }[];
  message?: string;
};
function unitItems(code: number, out: string): Item[] {
  const r = read<{ testResults: VtFile[] }>(UNIT);
  if (!r) return code ? whole('unit')(out, code) : [];
  return r.testResults.flatMap((f) => {
    const rel = f.name.replace(`${process.cwd()}/`, '');
    const bad = f.assertionResults.filter((a) => a.status === 'failed');
    if (!bad.length && f.message) return [{ kind: 'unit', name: rel, where: rel, first: firstLine(f.message) }];
    return bad.map((a) => ({
      kind: 'unit',
      name: a.fullName,
      where: rel,
      first: firstLine(a.failureMessages[0] ?? ''),
    }));
  });
}

const prevUnitFails = retry ? [...new Set(unitItems(0, '').map((i) => i.where))] : [];
const checks: Check[] = [
  {
    kind: 'lint',
    cmd: 'pnpm -s biome check . --diagnostic-level=error',
    parse: (o) => lines(o, /^\S+\.(ts|vue|css|json):\d+:\d+ /, 'lint'),
  },
  { kind: 'types', cmd: 'pnpm -s typecheck', parse: (o) => lines(o, /error TS\d+/, 'types') },
  { kind: 'deps', cmd: 'pnpm -s knip && pnpm -s depcruise', parse: whole('deps') },
  { kind: 'quality', cmd: 'pnpm -s quality', parse: (o, c) => (c ? lines(o, /^\[[\w-]+·/, 'quality') : []) },
  {
    kind: 'unit',
    cmd: `rm -f ${UNIT}; pnpm -s vitest run --reporter=dot --reporter=json --outputFile.json=${UNIT} ${prevUnitFails.join(' ')}`,
    parse: (o, c) => unitItems(c, o),
  },
  {
    kind: 'e2e',
    cmd: `env PLAYWRIGHT_JSON_OUTPUT_FILE=${E2E} pnpm -s playwright test --reporter=dot,json${retry ? ' --last-failed --no-deps' : ''}`,
    parse: () => e2eItems(),
  },
];
if (!retry) rmSync(E2E, { force: true });

const t0 = Date.now();
// 정적·단위는 병렬, e2e는 그 뒤 혼자: 같이 돌면 CPU를 다퉈 시간 초과형 거짓 실패가 난다.
const run = (c: Check, s: number) => sh(c.cmd, s).then((r) => ({ c, ...r }));
const fast = await Promise.all(checks.filter((c) => c.kind !== 'e2e').map((c) => run(c, 90)));
const runs = [...fast, ...(await Promise.all(checks.filter((c) => c.kind === 'e2e').map((c) => run(c, 200))))];
const items = runs.flatMap((r) => r.c.parse(r.out, r.code));

// 용의 커밋: 그 종류가 마지막으로 모두 통과한 커밋 이후, 걸린 파일을 건드린 커밋.
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const green = read<Record<string, string>>(GREEN) ?? {};
const suspects = (kind: string, file: string) => {
  const since = green[kind] ?? green['*'];
  if (!since) return '';
  const path = file.split(':')[0];
  try {
    const log = execFileSync('git', ['log', '--format=%h', `${since}..HEAD`, '--', ...(path ? [path] : [])], {
      encoding: 'utf8',
    });
    return (
      log.trim().split('\n').filter(Boolean).slice(0, 4).join(' ') ||
      `${since.slice(0, 7)} 이후 해당 파일 변경 없음(입력·의존 쪽 확인)`
    );
  } catch {
    return '';
  }
};
// 지난 실패만 다시 돈 결과는 전체 통과의 증거가 아니다.
if (!retry) for (const r of runs) if (!r.c.parse(r.out, r.code).length) green[r.c.kind] = head;
if (!items.length && !retry) green['*'] = head;
writeFileSync(GREEN, JSON.stringify(green, null, 1));

const secs = Math.round((Date.now() - t0) / 1000);
const timing = runs.map((r) => `${r.c.kind} ${r.s}s${r.code === 124 ? '(시간 초과)' : ''}`).join(' · ');
const row = (i: Item) =>
  `| ${i.kind} | ${i.name.replace(/\|/g, '\\|')} | ${i.where} | ${i.first.replace(/\|/g, '\\|')} | ${i.proof ?? ''} | ${suspects(i.kind, i.where)} |`;
const md = [
  `# 부채 ${items.length}건 · ${secs}s${retry ? ' (지난 실패만)' : ''}`,
  '',
  timing,
  '',
  ...(items.length
    ? ['| 종류 | 항목 | 위치 | 첫 줄 | 증거 | 용의 커밋 |', '|---|---|---|---|---|---|', ...items.map(row)]
    : ['부채 없음']),
  '',
].join('\n');
writeFileSync(`${DIR}/latest.md`, md);
for (const r of runs) writeFileSync(`${DIR}/${r.c.kind}.log`, r.out);
process.stdout.write(`${md}\n`);
if (items.length) process.stdout.write(`원인 로그: ${DIR}/<종류>.log · 고친 뒤: pnpm debt --retry\n`);
process.exit(items.length ? 1 : 0);
