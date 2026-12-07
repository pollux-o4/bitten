# EDIT-002 · 편집 입력 이미지

- 입력은 둘 중 하나: 갤러리 결과(`{ asset: id }`) 또는 올린 파일(`{ upload: id }`).
- 올리기: `POST /api/uploads`(본문 = PNG/JPEG/WebP 바이트, 최대 20MB) → `{ id, width, height }`. 크기는 파일 머리에서 읽는다. 형식이 아니면 415.
- 제출 시 host가 고른 엔진에 `/upload/image`로 올린 뒤 그래프에 파일 이름을 넣는다(엔진마다 따로).
- 편집 결과는 일반 결과와 같이 갤러리에 쌓이고, `task`·`sourceId`를 기록한다.
- 검증: `edit_002_*`.
