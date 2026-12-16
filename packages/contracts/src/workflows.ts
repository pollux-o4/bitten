import * as v from 'valibot';
import { Name } from './common.ts';

export const OPTION_KINDS = ['text', 'number', 'boolean', 'image'] as const;
export const OPTION_ROLES = ['image', 'prompt', 'seed', 'negative', 'model', 'sampling', 'size', 'etc'] as const;
const Secret = v.optional(v.picklist(['set', 'empty']));
export const WorkflowOptionDto = v.object({
  key: v.string(),
  node: v.string(),
  input: v.string(),
  type: v.string(),
  kind: v.picklist(OPTION_KINDS),
  value: v.unknown(),
  role: v.picklist(OPTION_ROLES),
  label: v.optional(v.string()),
  hint: v.optional(v.string()),
  choices: v.optional(v.array(v.string())),
  secret: Secret,
  /** WF-002 묶음 켜기: 이 스위치가 꺼지면 실행에서 빠지는 칸 노드. */
  controls: v.optional(v.array(v.string())),
});
export type WorkflowOptionDto = v.InferOutput<typeof WorkflowOptionDto>;

export const WorkflowDto = v.object({
  id: v.string(),
  name: v.string(),
  engine: v.string(),
  path: v.string(),
  nodes: v.number(),
  modified: v.number(),
  notes: v.array(v.string()),
});
export type WorkflowDto = v.InferOutput<typeof WorkflowDto>;

export const WorkflowGroupDto = v.object({
  stage: v.string(),
  title: v.string(),
  color: v.string(),
  folded: v.boolean(),
  nodes: v.array(v.object({ id: v.string(), type: v.string() })),
});
export type WorkflowGroupDto = v.InferOutput<typeof WorkflowGroupDto>;

const Box = { x: v.number(), y: v.number(), w: v.number(), h: v.number() };
const Socket = v.object({
  name: v.string(),
  label: v.optional(v.string()),
  type: v.string(),
  linked: v.optional(v.literal(true)),
  slot: v.optional(v.number()),
});
// mode: 0 켜짐 · 2 꺼짐 · 4 건너뜀
const LayoutParts = {
  nodes: v.array(
    v.object({
      id: v.string(),
      type: v.string(),
      title: v.string(),
      ...Box,
      mode: v.number(),
      color: v.optional(v.string()),
      bgcolor: v.optional(v.string()),
      widgets: v.optional(
        v.array(
          v.object({
            name: v.string(),
            value: v.unknown(),
            from: v.optional(v.string()),
            label: v.optional(v.string()),
            kind: v.optional(
              v.picklist(['text', 'textarea', 'number', 'toggle', 'combo', 'upload', 'special', 'action']),
            ),
            linked: v.optional(v.literal(true)),
            slot: v.optional(v.number()),
            action: v.optional(v.string()),
            secret: Secret,
          }),
        ),
      ),
      inputs: v.optional(v.array(Socket)),
      outputs: v.optional(v.array(Socket)),
      missing: v.optional(v.literal(true)),
      subgraph: v.optional(v.literal(true)),
    }),
  ),
  links: v.array(
    v.object({
      from: v.string(),
      to: v.string(),
      type: v.string(),
      fromSlot: v.optional(v.number()),
      toSlot: v.optional(v.number()),
    }),
  ),
  groups: v.array(v.object({ title: v.string(), ...Box, color: v.optional(v.string()) })),
};
export const SubLayoutDto = v.object({ name: v.string(), ...LayoutParts });
export const WorkflowLayoutDto = v.object({
  ...LayoutParts,
  subgraphs: v.optional(v.record(v.string(), SubLayoutDto)),
});
export type WorkflowLayoutDto = v.InferOutput<typeof WorkflowLayoutDto>;

export const MemberBlock = v.picklist(['noResult', 'unsupported', 'nodeMissing']);
export type MemberBlock = v.InferOutput<typeof MemberBlock>;

export const WorkflowDetailDto = v.object({
  blocked: v.optional(v.string()),
  ...WorkflowDto.entries,
  layout: v.optional(WorkflowLayoutDto),
  terms: v.optional(v.record(v.string(), v.object({ name: v.optional(v.string()), desc: v.optional(v.string()) }))),
  groups: v.array(WorkflowGroupDto),
  options: v.array(WorkflowOptionDto),
  shape: v.optional(v.array(v.string())),
  special: v.optional(v.array(v.object({ key: v.string(), node: v.string(), input: v.string(), type: v.string() }))),
  editor: v.optional(v.string()),
  memberBlock: v.optional(MemberBlock),
  graph: v.record(v.string(), v.unknown()),
});
export type WorkflowDetailDto = v.InferOutput<typeof WorkflowDetailDto>;

const Values = v.record(v.string(), v.unknown());

export const WorkflowOptionsDto = v.object({ values: Values });
export type WorkflowOptionsDto = v.InferOutput<typeof WorkflowOptionsDto>;

/** WF-004 */
export const WorkflowActDto = v.union([
  v.strictObject({ values: Values, action: v.pipe(v.string(), v.maxLength(512)) }),
  v.strictObject({
    values: Values,
    event: v.strictObject({
      id: v.number(),
      type: v.picklist(['click', 'input', 'close']),
      value: v.optional(v.union([v.pipe(v.string(), v.maxLength(100_000)), v.boolean()])),
    }),
  }),
]);
export type WorkflowActDto = v.InferOutput<typeof WorkflowActDto>;

/** ADR-0033 */
export interface SurfaceNodeDto {
  id: number;
  tag: string;
  attrs?: Record<string, string | boolean>;
  options?: { value: string; label: string; selected: boolean }[];
  kids?: (string | SurfaceNodeDto)[];
  row?: true;
}

/** detail = 콤보 목록·단추 이름이 반영된 상세, values = 확장이 바꾼 칸 값(이번 실행 값에 넣는다). */
export const WorkflowActResultDto = v.object({
  detail: WorkflowDetailDto,
  values: Values,
  layers: v.array(v.custom<SurfaceNodeDto>((x) => typeof x === 'object' && x !== null)),
  notices: v.array(v.string()),
  error: v.optional(v.string()),
  gone: v.optional(v.literal(true)),
});
export type WorkflowActResultDto = v.InferOutput<typeof WorkflowActResultDto>;

const Folder = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(120),
  v.check(
    (f) => !f.split('/').some((p) => p === '..' || p === '.') && !f.startsWith('/') && !f.includes('\\'),
    'bad folder',
  ),
);
export const PatchWorkflowDto = v.object({ name: v.optional(Name), folder: v.optional(Folder) });
export type PatchWorkflowDto = v.InferInput<typeof PatchWorkflowDto>;
const FolderPath = v.pipe(
  Folder,
  v.check((f) => f.split('/').every((p) => p.trim()), 'bad folder'),
);
export const PatchWorkflowFolderDto = v.pipe(
  v.object({ from: FolderPath, to: FolderPath }),
  v.check((d) => !d.to.startsWith(`${d.from}/`), 'folder into itself'),
);
export type PatchWorkflowFolderDto = v.InferInput<typeof PatchWorkflowFolderDto>;
// ComfyUI는 빈 폴더를 저장하지 않아 워크플로 이동으로 생성
export const CreateWorkflowFolderDto = v.object({
  path: FolderPath,
  workflows: v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(512))), v.minLength(1)),
});
export type CreateWorkflowFolderDto = v.InferInput<typeof CreateWorkflowFolderDto>;
export const RemoveWorkflowFolderDto = v.object({ path: FolderPath });

const Pair = v.tuple([v.number(), v.number()]);
const Bounds = v.tuple([v.number(), v.number(), v.number(), v.number()]);
// WF-003: 노드 키는 경로(`29:5`), sizes는 크기를 바꾼 노드만, subgroups는 상자 경로별 묶음 칸
export const PlacementDto = v.object({
  nodes: v.record(v.string(), Pair),
  sizes: v.optional(v.record(v.string(), Pair)),
  groups: v.array(Bounds),
  subgroups: v.optional(v.record(v.string(), v.array(Bounds))),
});
export type PlacementDto = v.InferOutput<typeof PlacementDto>;
// modified: 낙관적 잠금(파일 변경 시 409)
export const SaveLayoutDto = v.object({ modified: v.number(), placement: PlacementDto, values: v.optional(Values) });
export type SaveLayoutDto = v.InferInput<typeof SaveLayoutDto>;

export const RunDto = v.object({
  values: v.optional(Values, {}),
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  engine: v.optional(v.string()),
});
export type RunDto = v.InferInput<typeof RunDto>;

export const CustomDto = v.object({
  id: v.string(),
  name: v.string(),
  workflow: v.string(),
  exposed: v.array(v.string()),
  memberExposed: v.optional(v.array(v.string())),
  values: Values,
  createdAt: v.number(),
});
export type CustomDto = v.InferOutput<typeof CustomDto>;
export function memberKeysOf(c: Pick<CustomDto, 'exposed' | 'memberExposed'>): string[] {
  if (!c.memberExposed) return [...c.exposed];
  const open = new Set(c.memberExposed);
  return c.exposed.filter((k) => open.has(k));
}
export const CreateCustomDto = v.object({
  workflow: v.pipe(v.string(), v.minLength(1), v.maxLength(512)),
  name: Name,
  exposed: v.optional(v.array(v.string())),
});
export type CreateCustomDto = v.InferInput<typeof CreateCustomDto>;
export const PatchCustomDto = v.object({
  name: v.optional(Name),
  exposed: v.optional(v.array(v.string())),
  memberExposed: v.optional(v.array(v.string())),
  values: v.optional(Values),
});
export type PatchCustomDto = v.InferInput<typeof PatchCustomDto>;
