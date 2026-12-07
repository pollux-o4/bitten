# WF-001 · 보기 좋은 워크플로 내보내기

- 목적: bitten이 엔진에 보내는 API 그래프를 ComfyUI에서 그대로 열어 고칠 수 있는 UI 워크플로(JSON)로 내보낸다(`ADR-0001` 원형 유지).
- 배치 규칙(`packages/comfy/src/layout.ts`가 원본)
  - 노드마다 단계(stage)를 정한다: 불러오기 → 입력 → 조건 → 샘플링 → 출력. 단계 = 열, 단계 안은 위상 순서로 쌓는다.
  - 단계마다 그룹(제목·색)을 두고, 그룹끼리·노드끼리 겹치지 않는다. 간격은 격자(10px) 배수.
  - 연결은 왼쪽→오른쪽만 흐른다(되돌아가는 링크 없음).
  - 한 단계의 노드가 `SUBGRAPH_THRESHOLD`(5)개를 넘으면 그 단계를 서브그래프 하나로 접는다(ComfyUI `definitions.subgraphs`).
  - 노드 제목은 역할을 말한다(예: "모델", "프롬프트", "샘플러").
- 내보내기: `pnpm workflows:export` → `packages/comfy/workflows/ui/<id>.json`. `--install <ComfyUI URL>`이면 사용자 워크플로 `bitten/` 폴더에 넣는다.
- 검증: `wf_001_*` 단위(겹침·흐름·서브그래프 경계), 화면 검사는 ComfyUI 프런트엔드에 불러와 오류 없이 그려지는지 확인.
