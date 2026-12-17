# HOST-003 · 모델 용량

- 폴더 출처: 엔진이 보고한 모델 폴더(`ComfyPort.folderPaths()`, ComfyUI `/internal/folder_paths`)가 기본. host가 그 폴더를 읽을 수 없으면(엔진이 다른 기기) 그 엔진은 결과에서 빠진다. `BITTEN_MODEL_DIRS="<엔진 id>=<models 폴더>"`는 덮어쓰기용(선택).
- 엔진 응답은 믿지 않는다: 요청 2초 제한, 종류 64개·경로 합계 128개 상한, 절대 경로(POSIX `/…`, Windows `C:\…`)만, 1024자 이하. 디스크 조회는 동시에 8개까지.
- 경로 비교는 구분자(`\\`·`/`)를 정규화한 뒤 한다(`CFG-001` 규칙 5).
- 스캔(엔진이 알려 준 파일 + host가 읽은 크기·디스크)은 한 번 읽어 10초 기억한다. 읽는 중 온 요청은 같은 읽기를 기다리고, 엔진 목록이 바뀌거나 읽기가 실패하면 기억하지 않는다.
  - 파일 이름은 엔진 `/models/<종류>`(5초 제한, 종류당 2000개, 상대 경로만: 절대·드라이브·`..`·빈 조각·NUL·1024자 초과 거부)가 정본이다. 크기는 host가 엔진 폴더에서 찾은 경우에만 붙는다(원격 엔진은 비어 있음).
  - 엔진이 종류를 보고하지 않으면 ComfyUI 표준 폴더 이름으로 묻는다. 모델 확장자(safetensors·sft·ckpt·pt·pt2·pth·bin·pkl·gguf)만 센다.
  - 같은 실제 파일(장치:inode 기준이라 링크로 여러 경로에 보여도 하나, 크기를 모르면 `종류/이름`)은 한 줄로 합치고 `engines`를 잇는다. 별칭 종류(`clip`↔`text_encoders` 등)로 겹친 파일은 자기 폴더에서 찾은 종류로 둔다. 전체 5000개 상한.
- 리소스(위에서 아래로: 요약 → 종류 → 파일)
  - `GET /api/storage` → `StorageDto`: `disks`(폴더가 놓인 디스크: `id`=장치 번호·`name`=볼륨 이름·전체·남은 바이트, 같은 장치는 한 칸·라벨 이음), `roots`(모델이 실제로 놓인 폴더와 그 `disk` — 링크를 푼 종류 폴더의 부모, 안쪽은 바깥으로 합침 — 별 수·바이트, 큰 순), `files`·`bytes`·`unknown`(크기 모르는 수), `unreadable`(목록을 못 받은 엔진 id), `truncated`. 파일 목록은 담지 않는다(설정 폴링용).
  - `GET /api/model-kinds` → `ModelKindDto[]`: 종류별 `files`·`bytes`·`unknown`, 큰 순.
  - `GET /api/model-files?kind&q&dir&sort&offset&limit` → `ModelFilePageDto {items, dirs, total, offset, limit}`: `sort=size`(기본, 크기 큰 순·모르는 크기는 뒤) 또는 `name`(파일 이름, 숫자는 자연 순), 같으면 종류·이름. `q`는 이름·종류 부분 일치(대소문자 무시, 200자까지). `dir`은 이름의 첫 경로 조각(최상위는 `.`). `dirs`는 `dir`만 빼고 같은 조건으로 센 하위 폴더별 수·바이트(많은 순). 모르는 `sort`·잘못된 수는 기본값, `limit` 기본 50·1~200.
  - `GET /api/space` → `SpaceDto`: `disk`(보관함 디스크 이름표)·`total`·`free`(데이터 볼륨 `statfs`), `parts { library, trash, vault, models }`(자산은 SQLite `assets.size`의 `location`별 `SUM`으로 O(1) 합산, `models`는 모델 카탈로그 캐시 합계), `low`(남은 공간이 5 GiB 아래면 `true`). 큰 작업 전에는 `ensureSpace(bytes)`로 확인하고 부족하면 `507 space.insufficient`로 거부한다.
- 화면: 설정의 저장 공간 칸 하나가 디스크마다 누적 막대(모델·보관함·기타, 나머지는 남은 공간)와 그 디스크의 모델 위치를 보인다. 계산은 contracts `diskUsage` 한 곳(보관함이 모델 디스크 밖이면 한 칸 추가). 아래에 모델 수·크기, 휴지통 비우기, `모델 라이브러리` 진입. 홈은 `low`일 때 안내 한 줄을 띄운다. 라이브러리는(`#models`) 검색과 종류 목록, 종류를 고르면 그 파일을 쪽 단위로(`더 보기`). 파일 화면은 하위 폴더가 둘 이상이면 폴더 칩(전체·폴더별 수), 정렬(크기·이름)을 둔다. 폴더를 고르면 줄의 폴더 표시는 뺀다. 줄마다 `WF-002` 판정(contracts `fitOf`, 파일이 있는 엔진 중 가장 넉넉한 쪽 기준)이 빠듯·부족이면 한 줄로 알리고, 여유는 표시하지 않는다. 뒤로 가기로 한 단계씩 돌아간다.
- 시나리오: 거킨 `@HOST-003`(디스크 수치·같은 디스크 합치기·공간 부족 거부·디스크별 사용량)
- 검증: `host_003_*`(임시 폴더, 가짜 엔진이 보고한 폴더, 가짜 `SpaceProbe`). 화면에 `BITTEN_MODEL_DIRS` 같은 내부 이름을 쓰지 않는다.
