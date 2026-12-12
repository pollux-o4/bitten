# EDIT-001 · 작업별 편집 워크플로

- 상태: superseded · 대체: `ADR-0005`(내장 레시피 없음, 생성·편집은 사용자 워크플로 실행 `WF-002`·`CUS-001`). 아래는 기록용이며 코드에 없다.

- 출처: Lumen `image_edit` 레지스트리. 작업 정의(모델·LoRA·프롬프트 틀·입력 배선)는 `packages/comfy/src/tasks.ts`가 원본.
- 작업

| id              | 이름           | 모델                 | LoRA                      | 참고 이미지   |
| --------------- | -------------- | -------------------- | ------------------------- | ------------- |
| `instruct-edit` | 지시로 편집    | Krea 2 Turbo         | Krea 2 Identity Edit v1.2 | 선택          |
| `head-swap`     | 머리 교체      | Qwen Image 2.1 Turbo | BFS Head Swap v1.1        | 필수(새 머리) |
| `body-swap`     | 인물 전체 교체 | Qwen Image 2.1 Turbo | BFS Body Swap v1.0        | 필수(새 인물) |
| `pose-edit`     | 포즈 바꾸기    | Qwen Image 2.1 Turbo | VNCCS Pose Studio v2      | 필수(포즈)    |

- 크기: 출력은 원본 비율을 유지한 1MP, 32의 배수(SIZE-001 확장). 참고 이미지는 1MP 이하로 줄인다. 포즈 참고는 늘이지 않고 출력 캔버스 가운데에 맞춘다.
- 교체 작업의 프롬프트는 고정 틀 + 사용자 추가 지시(`Additional instruction:`)다. 사용자 지시는 비어도 된다(포즈·교체). 지시로 편집은 지시가 필수.
- 엔진: 작업에 필요한 UNET·CLIP·VAE·LoRA 파일과 노드가 모두 있는 엔진만 후보(HOST-002 규칙 그대로).
- 범위 밖: Lumen 캐릭터 시트(H3 영상 모델), 인페인팅 마스크.
- 검증: `edit_001_*` 그래프 단위 테스트, `BITTEN_GPU=1`이면 작업별 GPU 통합 테스트.
