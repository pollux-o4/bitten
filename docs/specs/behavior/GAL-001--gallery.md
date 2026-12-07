# GAL-001 · 갤러리와 결과 관리

- 범위: 결과 목록(최신 순), 즐겨찾기, 숨김(GAL-002)과 되돌리기. 출처 Lumen ASSET-001·002.
- 사후 조건: done 작업의 결과는 `GET /api/assets`에 나타나고 파일은 `/api/assets/:id/file`로 받는다. 이미지는 host 데이터 폴더(`data/`, 커밋 금지)에 저장한다.
- GAL-002 숨김: DELETE는 지우지 않고 숨긴다. restore로 되돌린다. 영구 삭제는 MVP 범위 밖.
- 검증: `gal_001_*`, `gal_002_*`.
