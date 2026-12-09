# EDIT-002 · 편집 입력 이미지

- 입력은 셋 중 하나: 갤러리 결과(`{ asset: id }`), 올린 파일(`{ upload: id }`), 엔진 `input/` 파일(`{ engineInput: name }`).
- 올리기: `POST /api/uploads`(본문 = PNG/JPEG/WebP 바이트, 최대 20MB) → `{ id, width, height }`. 크기는 파일 머리에서 읽는다. 형식이 아니면 415.
- 제출 시 host가 고른 엔진에 `/upload/image`로 올린 뒤 그래프에 파일 이름을 넣는다(엔진마다 따로). 같은 바이트(`sha256`)는 SQLite 기록(`input-upload`)과 `inputExists`로 확인해 재사용하고, 엔진에서 사라졌으면 다시 올린다. `{ engineInput }`은 업로드 없이 이름을 그대로 쓴다.
- 엔진 `input/` 목록: `GET /api/engines/:id/inputs`.
- 편집 결과는 일반 결과와 같이 갤러리에 쌓이고, `task`·`sourceId`를 기록한다.
- 검증: `edit_002_*`, `gal_004_*`.
