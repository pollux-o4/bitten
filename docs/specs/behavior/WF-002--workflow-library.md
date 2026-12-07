# WF-002 · 워크플로 보관·보기·실행

- 원본: 각 엔진의 userdata `workflows/` 폴더(ComfyUI가 기본으로 인식하는 자리, 하위 폴더 포함). bitten은 따로 보관하지 않는다(`ADR-0003`). id = `<엔진 id>:<workflows/ 기준 경로>`.
- 형식: ComfyUI UI 워크플로(0.4, 서브그래프 포함)를 그대로 둔다. API 형식 파일도 읽는다.
- 들이는 길 4가지:
  1. ComfyUI에서 저장 → 같은 폴더라 바로 목록에 보인다.
  2. 끌어 놓기: 워크플로 탭에 `.json`·`.png`·`.webp`를 놓는다.
  3. 올리기: 파일 선택, CLI는 `bitten workflow import <file>`.
  4. 직접 만들기: ComfyUI 편집기를 열어 만들고 저장한다(1번으로 이어짐).
- 파일 읽기(ComfyUI `getWorkflowDataFromFile`과 같은 규칙): JSON은 모든 값에 `class_type`이 있으면 API, 아니면 UI. PNG는 `tEXt`/`iTXt`의 `workflow`·`prompt`, WebP는 EXIF IFD0의 `workflow:`·`prompt:`. UI가 있으면 UI를 쓴다. 둘 다 없으면 400, 같은 이름이 있으면 409(덮어쓰지 않는다).
- 실행 변환(UI → API): ComfyUI 프론트엔드 `graphToPrompt`·`ExecutableNodeDTO`와 같은 결과를 낸다.
  - 위젯 이름·순서는 엔진 `/object_info`가 원본이다(`input_order`, `control_after_generate`·업로드 위젯 자리, V3 동적 콤보 `이름.하위`, 빈 값은 기본값).
  - 꺼짐(2)은 빠지고 그 연결도 빠진다. 우회(4)는 맞는 타입의 입력을 이어 준다. Reroute·PrimitiveNode·Note는 프롬프트에 없다. 서브그래프 안 노드 id는 `바깥:안`.
  - 엔진에 없는 노드가 연결돼 있으면 실패한다. 연결 없는 프론트엔드 전용 노드와 확장 위젯 값(예: rgthree)은 빼고 `notes`로 알린다.
- 옵션: 변환된 프롬프트에서 링크가 아닌 입력값 하나가 옵션 하나다. 키는 `<노드 id>.<입력 이름>`, `LoadImage.image`는 image.
- 보기: 단계 묶음은 왼쪽→오른쪽이고, `SUBGRAPH_THRESHOLD`(5)개를 넘으면 접는다. 한 층에 4±1개까지 둔다.
- 세부 설정과 배선은 ComfyUI 편집기에서 바꾼다. 실행 값은 `RunDto.values`로 그때만 덮는다.
- 실행: 파일이 있는 엔진에서 돌린다.
- 검증: `wf_002_*`(파일 읽기·변환·옵션), host 라우트·CLI 테스트, e2e 끌어 놓기→목록. 변환 정답은 실제 ComfyUI 프론트엔드의 `graphToPrompt` 출력과 대조해 맞췄다(합성 픽스처로 회귀 고정).
