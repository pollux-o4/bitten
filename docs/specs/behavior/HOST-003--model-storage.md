# HOST-003 · 모델 용량

- 폴더 출처: 엔진이 보고한 모델 폴더(`ComfyPort.folderPaths()`, ComfyUI `/internal/folder_paths`)가 기본. host가 그 폴더를 읽을 수 없으면(엔진이 다른 기기) 그 엔진은 결과에서 빠진다. `BITTEN_MODEL_DIRS="<엔진 id>=<models 폴더>"`는 덮어쓰기용(선택).
- 엔진 응답은 믿지 않는다: 요청 2초 제한, 종류 64개·경로 합계 128개 상한, 절대 경로(POSIX `/…`, Windows `C:\…`)만, 1024자 이하. 디스크 조회는 동시에 8개까지.
- 경로 비교는 구분자(`\\`·`/`)를 정규화한 뒤 한다(`CFG-001` 규칙 5).
- `/api/storage`
  - `disks`: 폴더가 놓인 디스크의 전체·남은 바이트(`statfs`). 같은 장치에 있는 엔진들은 한 칸으로 합치고 라벨을 잇는다.
  - `models`: 엔진이 가진 모델 파일 목록 `{kind, name, bytes?, engines}`. 이름은 엔진 `/models/<종류>`(5초 제한, 종류당 2000개, 상대 경로만: 절대·드라이브·`..`·빈 조각·NUL·1024자 초과 거부)가 정본이다. 크기는 host가 엔진 폴더에서 찾은 경우에만 붙는다(원격 엔진은 비어 있음).
  - 엔진이 종류를 보고하지 않으면 ComfyUI 표준 폴더 이름으로 묻는다. 모델 확장자(safetensors·sft·ckpt·pt·pt2·pth·bin·pkl·gguf)만 센다.
  - 같은 실제 파일(경로 기준, 경로를 모르면 `종류/이름`)은 한 줄로 합치고 `engines`를 잇는다. 별칭 종류(`clip`↔`text_encoders` 등)로 겹친 파일은 자기 폴더에서 찾은 종류로 둔다.
  - `unreadable`: 목록을 받지 못한 엔진 id. `truncated`: 전체 5000개 상한에 걸림.
- 화면: 설정 탭의 저장 공간·모델 타일(`DESIGN.md`).
- 검증: `host_003_*`(임시 폴더, 가짜 엔진이 보고한 폴더). 화면에 `BITTEN_MODEL_DIRS` 같은 내부 이름을 쓰지 않는다.
