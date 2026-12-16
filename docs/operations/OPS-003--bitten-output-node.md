# OPS-003 · 엔진에 bitten 출력 노드 깔기

- 대상: `ADR-0034` 친구 소리 실행 · 정본: 저장소의 `packages/comfy/nodes/bitten_output`.
- 친구 실행이 일어나는 **방장 PC의 엔진마다** 한 번. 친구 기기에는 깔지 않는다.

## 깔기

1. 그 엔진의 ComfyUI 폴더 `custom_nodes/` 아래에 `bitten_output` 폴더를 둔다. 개발 PC는 링크, 배포본은 복사: `ln -s <bitten>/packages/comfy/nodes/bitten_output <ComfyUI>/custom_nodes/bitten_output`.
2. ComfyUI를 다시 시작한다. 추가 Python 패키지는 없다(ComfyUI에 이미 있는 numpy만 씀).

## 확인

- `GET <엔진>/object_info/BittenStreamOutput`의 `description`이 `bitten/<BITTEN_NODE_VERSION>`으로 끝난다.
- 설정 › 함께 쓰기 › 공개할 워크플로에서 소리 워크플로 줄이 "이 엔진에 bitten 출력 노드가 필요"에서 공개 상태 설명으로 바뀐다.
- 판을 올리면(`BITTEN_NODE_VERSION`) 링크한 엔진은 다시 시작만, 복사한 엔진은 다시 복사한다.
