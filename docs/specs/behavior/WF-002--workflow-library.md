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
- 옵션: 변환된 프롬프트에서 링크가 아닌 입력값 하나가 옵션 하나다. 키는 `<노드 id>.<입력 이름>`, `LoadImage.image`는 image. 콤보 입력(모델 파일·샘플러 등)은 엔진 `/object_info`의 선택지(`choices`)를 실어 화면에서 찾아 고르게 한다(타이핑 없음). 목록에 없는 현재 값은 경고한다.
- 목록: 폴더별 묶음. 12개를 넘으면 최상위만 펼치고 펼침 상태는 기기에 기억한다. 8개를 넘으면 경로 검색을 보인다(찾는 중엔 모두 펼침). 올리기는 머리글에 둔다.
- 관리: 이름 바꾸기·폴더 옮기기(`PATCH {name?, folder?}`, folder ''는 최상위, `..`·절대 경로는 400), 복제(같은 폴더에 `<이름> 복사본[ n]`), 삭제(화면에서 한 번 더 확인, 되돌릴 수 없음). 모두 엔진 `workflows/` 파일을 직접 바꾸므로 ComfyUI에도 바로 반영된다.
- 보기: UI 형식이면 ComfyUI 편집기와 같은 배치·색으로 그래프 지도를 그린다(`layout`: 노드 위치·크기·색·mode, 연결 타입, 묶음). 노드 본문에는 이 화면에서 바꿀 수 있는 값을 위젯 줄처럼 보인다. API 형식이면 단계 묶음(왼쪽→오른쪽, `SUBGRAPH_THRESHOLD`(5)개 넘으면 접기)으로 대신한다.
- 세부 설정과 배선은 ComfyUI 편집기에서 바꾼다. 실행 값은 `RunDto.values`로 그때만 덮는다.
- 실행: 파일이 있는 엔진에서 돌린다.
- 검증: `wf_002_*`(파일 읽기·변환·옵션·배치·복제·폴더 옮기기), host 라우트·CLI 테스트, e2e 끌어 놓기→목록. 변환 정답은 실제 ComfyUI 프론트엔드의 `graphToPrompt` 출력과 대조해 맞췄다(합성 픽스처로 회귀 고정).
