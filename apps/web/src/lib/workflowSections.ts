import type { WorkflowLayoutDto, WorkflowOptionDto } from '@bitten/contracts';
import { t } from '@bitten/ui';

/**
 * WF-002 값 배치 규칙(순수 함수). 이번 실행 값을 그래프 지도와 같은 단위로 나눈다:
 * 주요 값(이미지·프롬프트·시드·부정 프롬프트) → ComfyUI 묶음 → 노드. 그래프에서 노드를 고르면 같은 노드 칸으로 간다.
 */
interface NodeValues {
  id: string;
  title: string;
  options: WorkflowOptionDto[];
}
export interface Section {
  key: string;
  title: string;
  color?: string | undefined;
  nodes: NodeValues[];
}

const KEY_INPUTS = new Set(['text', 'prompt', 'negative_prompt', 'seed', 'noise_seed']);
/** 자주 바꾸는 값: 입력 이미지·프롬프트·시드. 모델 파일·sigmas 같은 설정 값은 묶음에 둔다. */
const isKeyOption = (o: Pick<WorkflowOptionDto, 'kind' | 'input' | 'choices'>) =>
  o.kind === 'image' || (!o.choices?.length && KEY_INPUTS.has(o.input));

/** 주요 값 순서: 이미지 → 주 프롬프트 → 시드 → 부정 프롬프트(드물게 고친다). */
function keyRank(o: WorkflowOptionDto): number {
  if (o.kind === 'image') return 0;
  if (o.negative) return 3;
  return o.kind === 'text' ? 1 : 2;
}

const PURPOSES = {
  model: 'workflow.section.model',
  size: 'workflow.section.size',
  sampling: 'workflow.section.sampling',
  etc: 'workflow.section.etc',
} as const;
type Purpose = keyof typeof PURPOSES;
const SIZE = new Set(['width', 'height', 'megapixels', 'aspect_ratio', 'resolution']);
const SAMPLING = new Set(['steps', 'cfg', 'guidance', 'sampler_name', 'scheduler', 'denoise', 'sigmas']);
/** 묶음이 없는 노드의 용도. 노드 종류 이름과 입력 이름으로 가린다. */
function purposeOf(n: NodeValues): Purpose {
  const type = n.options[0]?.type ?? '';
  if (/loader/i.test(type) || n.options.some((o) => /\.(safetensors|gguf|ckpt|pth?|bin)$/i.test(String(o.value))))
    return 'model';
  if (n.options.some((o) => SAMPLING.has(o.input)) || /sampler|scheduler|guid|noise/i.test(type)) return 'sampling';
  if (n.options.some((o) => SIZE.has(o.input))) return 'size';
  return 'etc';
}
/** 묶음 밖 값이 이보다 많으면 용도별로 나눈다(적으면 한 칸이 더 빨리 읽힌다). */
const SPLIT_AFTER = 8;

type Box = { x: number; y: number; w: number; h: number };
const inside = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** 노드 → 담는 묶음 중 가장 작은 것의 번호(없으면 -1). O(n·g). */
export function groupOfNodes(layout: WorkflowLayoutDto): Map<string, number> {
  const out = new Map<string, number>();
  for (const n of layout.nodes) {
    let best = -1;
    let area = Number.POSITIVE_INFINITY;
    layout.groups.forEach((g, i) => {
      if (inside(g, n.x + n.w / 2, n.y) && g.w * g.h < area) {
        best = i;
        area = g.w * g.h;
      }
    });
    out.set(n.id, best);
  }
  return out;
}

/**
 * 묶음은 그래프 읽는 순서(왼→오, 위→아래), 묶음 안 노드도 같은 순서. 주요 값은 맨 앞 '주요 값' 칸으로 뺀다.
 * 배치가 없으면(API 형식) 노드 번호순 한 칸. O(n log n + n·g).
 */
/** titles: 노드 id → 보일 이름(서브그래프 안쪽 포함). 없으면 배치 제목 → 노드 type. */
export function sectionsOf(
  options: readonly WorkflowOptionDto[],
  layout?: WorkflowLayoutDto,
  titles?: ReadonlyMap<string, string>,
): Section[] {
  const byNode = new Map<string, WorkflowOptionDto[]>();
  const key: WorkflowOptionDto[] = [];
  for (const o of options) {
    if (isKeyOption(o)) {
      key.push(o);
      continue;
    }
    const list = byNode.get(o.node);
    if (list) list.push(o);
    else byNode.set(o.node, [o]);
  }
  const meta = new Map(layout?.nodes.map((n) => [n.id, n]));
  const nodeOf = (id: string, opts: WorkflowOptionDto[]): NodeValues => ({
    id,
    title: titles?.get(id) ?? meta.get(id)?.title ?? opts[0]?.type ?? id,
    options: opts,
  });
  const reading = (a: Box, b: Box) => a.x - b.x || a.y - b.y;
  const pos = (id: string): Box => meta.get(id) ?? { x: Number(id) || 0, y: 0, w: 0, h: 0 };

  const sections: Section[] = [];
  key.sort((a, b) => keyRank(a) - keyRank(b));
  if (key.length)
    sections.push({ key: 'key', title: t('workflow.section.key'), nodes: [{ id: '', title: '', options: key }] });

  const groupIdx = layout ? groupOfNodes(layout) : new Map<string, number>();
  const buckets = new Map<number, NodeValues[]>();
  for (const [id, opts] of byNode) {
    // 서브그래프 안쪽 노드(18:7)는 최상위 상자(18)의 묶음을 따른다.
    const g = groupIdx.get(id) ?? groupIdx.get(id.split(':')[0] ?? '') ?? -1;
    const list = buckets.get(g);
    const node = nodeOf(id, opts);
    if (list) list.push(node);
    else buckets.set(g, [node]);
  }
  const groups = layout?.groups ?? [];
  const order = [...buckets.keys()].sort((a, b) => {
    if (a < 0 || b < 0) return b - a; // 묶음 밖은 맨 뒤
    return reading(groups[a] as Box, groups[b] as Box);
  });
  for (const g of order) {
    const nodes = (buckets.get(g) ?? []).sort((a, b) => reading(pos(a.id), pos(b.id)));
    const group = groups[g];
    if (!group && nodes.reduce((n, x) => n + x.options.length, 0) > SPLIT_AFTER) {
      for (const [p, title] of Object.entries(PURPOSES)) {
        const of = nodes.filter((n) => purposeOf(n) === p);
        if (of.length) sections.push({ key: `p-${p}`, title: t(title), nodes: of });
      }
      continue;
    }
    sections.push({
      key: `g${g}`,
      title: group?.title || t(groups.length ? 'workflow.section.outside' : 'workflow.section.all'),
      color: group?.color,
      nodes,
    });
  }
  return sections;
}

/** 이미지는 썸네일 줄(thumbs), 나머지는 칸 격자(fields). 빈 쪽은 빠진다. O(n). */
export function fieldParts(options: readonly WorkflowOptionDto[]) {
  const thumbs: WorkflowOptionDto[] = [];
  const fields: WorkflowOptionDto[] = [];
  for (const o of options) (o.kind === 'image' ? thumbs : fields).push(o);
  return [
    { kind: 'thumbs' as const, options: thumbs },
    { kind: 'fields' as const, options: fields },
  ].filter((p) => p.options.length);
}

const LONG = 24;
/** 한 줄을 다 쓰는 값: 자유 글(프롬프트·sigmas 등)과 이름이 긴 고르기(모델 파일 등, 잘리면 구분이 안 된다). */
export const isWideOption = (o: WorkflowOptionDto) =>
  o.choices?.length ? String(o.value ?? '').length > LONG : o.kind === 'text';

/** 지도·값 칸·시트가 함께 쓰는 노드 순서: 주요 값의 노드 → 묶음 순서. 중복 없음. O(n). */
export function nodeOrder(sections: readonly Section[]): string[] {
  const seen = new Set<string>();
  for (const s of sections)
    for (const n of s.nodes) {
      if (n.id) seen.add(n.id);
      else for (const o of n.options) seen.add(o.node);
    }
  return [...seen];
}
