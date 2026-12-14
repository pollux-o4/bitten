// 워크플로·커스텀(WF·CUS).
import * as v from 'valibot';
import { Name } from './common.ts';

/** WF-002: 옵션 하나(링크가 아닌 입력값). 키 `<노드>.<입력>`. */
export const OPTION_KINDS = ['text', 'number', 'boolean', 'image'] as const;
/** 옵션이 하는 일(작업 이름·값 배치의 기준). 판정은 domain `option-role`. */
export const OPTION_ROLES = ['image', 'prompt', 'seed', 'negative', 'model', 'sampling', 'size', 'etc'] as const;
export const WorkflowOptionDto = v.object({
  key: v.string(),
  node: v.string(),
  input: v.string(),
  /** 노드 종류(예: KSampler). 라벨은 화면이 정한다. */
  type: v.string(),
  kind: v.picklist(OPTION_KINDS),
  value: v.unknown(),
  role: v.picklist(OPTION_ROLES),
  /** ComfyUI가 보여 주는 입력 이름(object_info display_name). 없으면 비움. */
  label: v.optional(v.string()),
  /** ComfyUI 입력 설명(object_info tooltip). */
  hint: v.optional(v.string()),
  /** 콤보(모델 파일·샘플러 등)면 엔진이 아는 선택지. ComfyUI 드롭다운과 같은 목록이다. */
  choices: v.optional(v.array(v.string())),
});
export type WorkflowOptionDto = v.InferOutput<typeof WorkflowOptionDto>;

/**
 * WF-002: 엔진 userdata `workflows/` 폴더의 파일 하나. ComfyUI가 원본이다.
 * id = `<엔진 id>:<workflows/ 아래 경로>`(URL에서는 encodeURIComponent). notes = 옮기지 못한 확장 위젯 등(비면 프론트엔드와 같은 결과).
 */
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

/** WF-002: 보기 묶음(단계). folded면 접어서 보여준다. */
export const WorkflowGroupDto = v.object({
  stage: v.string(),
  title: v.string(),
  color: v.string(),
  folded: v.boolean(),
  nodes: v.array(v.object({ id: v.string(), type: v.string() })),
});
export type WorkflowGroupDto = v.InferOutput<typeof WorkflowGroupDto>;

const Box = { x: v.number(), y: v.number(), w: v.number(), h: v.number() };
/** WF-002: ComfyUI 편집기에 보이는 그대로의 노드 배치(UI JSON일 때만). 미리보기 지도용. mode 0 켜짐 · 2 꺼짐 · 4 건너뜀. */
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
      /** 노드 본문 위젯 줄(ComfyUI와 같은 값, 이름은 엔진 /object_info). name ''은 이름 모르는 확장 위젯 값. */
      widgets: v.optional(
        v.array(
          v.object({
            name: v.string(),
            value: v.unknown(),
            from: v.optional(v.string()),
            label: v.optional(v.string()),
          }),
        ),
      ),
      /** 엔진에 없는 노드. */
      missing: v.optional(v.literal(true)),
      /** 서브그래프 컨테이너(title은 정의 이름). */
      subgraph: v.optional(v.literal(true)),
    }),
  ),
  links: v.array(v.object({ from: v.string(), to: v.string(), type: v.string() })),
  groups: v.array(v.object({ title: v.string(), ...Box, color: v.optional(v.string()) })),
};
export const SubLayoutDto = v.object({ name: v.string(), ...LayoutParts });
/**
 * 서브그래프 안쪽: 컨테이너 인스턴스 경로('57') → 내부 배치. 내부 노드 id는 실행 옵션과 같은 경로('57:27').
 * 바깥 인터페이스(포트)는 경계 노드 type '@subgraph-input'·'@subgraph-output'으로 온다.
 */
export const WorkflowLayoutDto = v.object({
  ...LayoutParts,
  subgraphs: v.optional(v.record(v.string(), SubLayoutDto)),
});
export type WorkflowLayoutDto = v.InferOutput<typeof WorkflowLayoutDto>;

export const WorkflowDetailDto = v.object({
  /** 실행으로 바꿀 수 없을 때 까닭(엔진에 없는 노드 등). 있으면 지도만 보이고 실행·커스텀은 막힌다. */
  blocked: v.optional(v.string()),
  ...WorkflowDto.entries,
  layout: v.optional(WorkflowLayoutDto),
  /** 이 워크플로에 나오는 공식 노드 type → 한국어 이름·한 줄 설명(용어집). 모르는 노드(커스텀)는 없다. */
  terms: v.optional(v.record(v.string(), v.object({ name: v.string(), desc: v.string() }))),
  groups: v.array(WorkflowGroupDto),
  options: v.array(WorkflowOptionDto),
  /** 값을 바꾸면 입력 칸 구성이 바뀌는 옵션 키. 바꾼 뒤 `POST …/options`로 다시 받는다. */
  shape: v.optional(v.array(v.string())),
  /** ComfyUI에서만 고칠 수 있는 칸(그리기·좌표 등 전용 편집기). */
  special: v.optional(v.array(v.object({ key: v.string(), node: v.string(), input: v.string(), type: v.string() }))),
  /** 이 워크플로가 있는 ComfyUI 주소. */
  editor: v.optional(v.string()),
  /** SHARE-001: 그림 출력이 있는가(없으면 친구에게 보이지 않는다). 실행 형식으로 못 읽으면 없다. */
  picture: v.optional(v.boolean()),
  graph: v.record(v.string(), v.unknown()),
});
export type WorkflowDetailDto = v.InferOutput<typeof WorkflowDetailDto>;

const Values = v.record(v.string(), v.unknown());

/** WF-002: 고른 값으로 입력 칸 구성을 다시 받는다(파일은 그대로). */
export const WorkflowOptionsDto = v.object({ values: Values });
export type WorkflowOptionsDto = v.InferOutput<typeof WorkflowOptionsDto>;

const Folder = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(120),
  v.check(
    (f) => !f.split('/').some((p) => p === '..' || p === '.') && !f.startsWith('/') && !f.includes('\\'),
    'bad folder',
  ),
);
/** WF-002: 이름 바꾸기·폴더 옮기기 = 엔진 workflows/ 안에서 파일 옮기기(folder ''는 최상위). 세부 값은 ComfyUI 편집기나 실행 값(RunDto)으로 바꾼다. */
export const PatchWorkflowDto = v.object({ name: v.optional(Name), folder: v.optional(Folder) });
export type PatchWorkflowDto = v.InferInput<typeof PatchWorkflowDto>;
/** WF-002 폴더 동작의 폴더: 최상위('')와 빈 단계('a//b', 'a/')는 폴더가 아니다. */
const FolderPath = v.pipe(
  Folder,
  v.check((f) => f.split('/').every((p) => p.trim()), 'bad folder'),
);
/** WF-002: 폴더 이름 바꾸기(하위 폴더 포함). 자기 안으로는 옮길 수 없다. */
export const PatchWorkflowFolderDto = v.pipe(
  v.object({ from: FolderPath, to: FolderPath }),
  v.check((d) => !d.to.startsWith(`${d.from}/`), 'folder into itself'),
);
export type PatchWorkflowFolderDto = v.InferInput<typeof PatchWorkflowFolderDto>;
/** WF-002: 새 폴더 = 고른 워크플로를 그 폴더로 옮기기(ComfyUI는 빈 폴더를 저장하지 않는다). */
export const CreateWorkflowFolderDto = v.object({
  path: FolderPath,
  workflows: v.pipe(v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(512))), v.minLength(1)),
});
export type CreateWorkflowFolderDto = v.InferInput<typeof CreateWorkflowFolderDto>;
export const RemoveWorkflowFolderDto = v.object({ path: FolderPath });

/** WF-003 배치: 노드 id → ComfyUI pos [x, y] · 묶음 순서대로 bounding [x, y, w, h]. */
const Pair = v.tuple([v.number(), v.number()]);
export const PlacementDto = v.object({
  nodes: v.record(v.string(), Pair),
  groups: v.array(v.tuple([v.number(), v.number(), v.number(), v.number()])),
});
export type PlacementDto = v.InferOutput<typeof PlacementDto>;
/** WF-003 배치 저장: modified는 연 때의 파일 수정 시각(다르면 409 — 그 사이 ComfyUI에서 저장함). */
export const SaveLayoutDto = v.object({ modified: v.number(), placement: PlacementDto });
export type SaveLayoutDto = v.InferInput<typeof SaveLayoutDto>;

/** WF-002·CUS-001: 실행. 이미지 옵션 값은 ImageInput. */
export const RunDto = v.object({
  values: v.optional(Values, {}),
  count: v.optional(v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(4)), 1),
  engine: v.optional(v.string()),
});
export type RunDto = v.InferInput<typeof RunDto>;

/**
 * CUS-001: 홈에 승격한 워크플로. 칸은 세 겹: 워크플로 옵션 ⊇ exposed(방장이 바꿀 칸) ⊇ memberExposed(친구도 바꿀 칸).
 * values = 고정값. memberExposed가 없으면 exposed 전부(memberKeysOf).
 */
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
/** SHARE-001 6: 친구가 바꿀 칸. 늘 exposed의 부분집합(exposed 순서). 정하지 않았으면 exposed 전부. O(칸 수). */
export function memberKeysOf(c: Pick<CustomDto, 'exposed' | 'memberExposed'>): string[] {
  if (!c.memberExposed) return [...c.exposed];
  const open = new Set(c.memberExposed);
  return c.exposed.filter((k) => open.has(k));
}
/**
 * CUS-001 고정 글: 프롬프트 역할인데 이 사람이 못 바꾸는 칸(값이 있는 것만). 그림을 크게 정하므로 실행 화면에 읽기 전용으로 보인다.
 * 친구가 친 프롬프트가 결과를 다 정한다고 착각하지 않게. O(n).
 */
function fixedPrompts<T extends { key: string; role?: string | undefined; value?: unknown }>(
  options: readonly T[],
  open: readonly string[],
  values: Readonly<Record<string, unknown>> = {},
): T[] {
  const can = new Set(open);
  return options.flatMap((o) => {
    if (o.role !== 'prompt' || can.has(o.key)) return [];
    const value = o.key in values ? values[o.key] : o.value;
    return typeof value === 'string' && value.trim() ? [{ ...o, value }] : [];
  });
}
/**
 * 프롬프트가 결과를 다 못 정하는 상태: 이 사람이 바꿀 프롬프트가 있는데, 못 바꾸는 프롬프트 글도 남았다.
 * 실행 화면은 기대를 맞추는 상태 한 줄을, 방장 공유 목록은 고칠 곳을 보인다(같은 규칙). O(n).
 */
export function promptOverridden(
  options: readonly { key: string; role?: string | undefined; value?: unknown }[],
  open: readonly string[],
  values: Readonly<Record<string, unknown>> = {},
): boolean {
  const can = new Set(open);
  return options.some((o) => o.role === 'prompt' && can.has(o.key)) && fixedPrompts(options, open, values).length > 0;
}
export const CreateCustomDto = v.object({
  workflow: v.pipe(v.string(), v.minLength(1), v.maxLength(512)),
  name: Name,
  /** 없으면 주 프롬프트 한 칸(CUS-001). */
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
