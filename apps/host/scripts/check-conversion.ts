// WF-002 변환 검사: 켜져 있는 엔진의 공식 템플릿과 내 워크플로를 모두 읽어 본다(생성하지 않는다). 노드가 없는 것은 따로 센다.
// 실행: pnpm check:conversion [엔진 주소…]  — 주소가 없으면 .env의 엔진.
import { createComfyHttp, createFrontendReader } from '@bitten/comfy';
import { optionsOf, specialsOf } from '@bitten/domain';
import { engineSpecs } from '../src/config.ts';

const urls = process.argv.slice(2);
const bases = urls.length ? urls : engineSpecs(process.env).map((e) => e.baseUrl);
const reader = createFrontendReader();
let failed = 0;

const say = (line: string) => process.stdout.write(`${line}\n`);
const tally = (m: ReadonlyMap<string, number>) =>
  [...m]
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${t}(${n})`)
    .join(', ') || '-';

type Template = { name: string };
const getJson = async <T>(url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return (await res.json()) as T;
};

for (const base of bases) {
  const engine = createComfyHttp({ id: base, label: base, baseUrl: base, reader });
  const index = await getJson<{ templates: Template[] }[]>(`${base}/templates/index.json`);
  const jobs: [string, () => Promise<unknown>][] = [
    ...new Map(
      index
        .flatMap((g) => g.templates)
        .map((t) => [`템플릿 ${t.name}`, () => getJson(`${base}/templates/${t.name}.json`)] as const),
    ),
    ...(await engine.workflowFiles())
      .filter((f) => f.path.endsWith('.json'))
      .map((f): [string, () => Promise<unknown>] => [`파일 ${f.path}`, () => engine.readWorkflow(f.path)]),
  ];
  const count = { ok: 0, missing: 0, failed: 0 };
  const missing = new Map<string, number>();
  const special = new Map<string, number>();
  const files = new Set<string>();
  for (const [name, load] of jobs) {
    let reading: Awaited<ReturnType<typeof engine.interpret>>;
    try {
      reading = await engine.interpret(await load());
    } catch (err) {
      count.failed++;
      say(`  실패 ${name}: ${String(err)}`);
      continue;
    }
    if (reading.blocked?.startsWith('missing node types')) {
      count.missing++;
      for (const t of reading.blocked.slice(20).split(', ')) missing.set(t, (missing.get(t) ?? 0) + 1);
    } else if (!reading.prompt) {
      count.failed++;
      say(`  실패 ${name}: ${reading.blocked}`);
    } else {
      count.ok++;
      for (const s of specialsOf(reading.prompt, reading.special)) {
        const key = `${s.type}.${s.input}`;
        special.set(key, (special.get(key) ?? 0) + 1);
      }
      for (const o of optionsOf(reading.prompt)) {
        const list = reading.choices?.[o.key];
        if (
          list &&
          typeof o.value === 'string' &&
          /\.(safetensors|sft|gguf|pt|pth|ckpt)$/.test(o.value) &&
          !list.includes(o.value)
        ) {
          files.add(name);
        }
      }
    }
  }
  failed += count.failed;
  say(
    `${base}: 전체 ${jobs.length} · 변환 ${count.ok} (그중 모델 파일 없음 ${files.size}) · 노드 없음 ${count.missing} · 실패 ${count.failed}`,
  );
  say(`  없는 노드: ${tally(missing)}`);
  say(`  ComfyUI 전용 칸: ${tally(special)}`);
}
await reader.close();
process.exitCode = failed ? 1 : 0;
