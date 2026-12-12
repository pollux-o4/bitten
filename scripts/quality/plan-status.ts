// PLAN-001 상태표: 계획 상태를 보는 유일한 화면. `pnpm plan`
import { planRows } from './rules/plan.ts';

const label = (r: ReturnType<typeof planRows>[number]['result']) =>
  'error' in r
    ? `오류(${r.error})`
    : r.source === 'tests'
      ? `${r.status}${r.missing.length ? ` · 남은 검사 ${r.missing.join(', ')}` : ''}`
      : `${r.status} (수동)`;
for (const { file, result } of planRows())
  process.stdout.write(`${file.replace(/^plan\//, '').padEnd(48)} ${label(result)}\n`);
