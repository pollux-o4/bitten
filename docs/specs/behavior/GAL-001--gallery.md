# GAL-001 · 갤러리와 결과 관리

- 범위: 결과 목록(최신 순), 즐겨찾기, 이름·태그 부분 수정, 휴지통·복구·영구 삭제(GAL-002). 출처 Lumen ASSET-001·002.
- 사후 조건: done 작업의 결과는 `GET /api/assets`에 나타나고 파일은 `/api/assets/:id/file`로 받는다. 이미지는 host 데이터 폴더(`data/`, 커밋 금지)에 저장한다.
- 묶음(같은 프롬프트 연속 결과): 칸을 누르면 그 자리에서 최대 4장이 떠올라 펼쳐진다(살짝 보기). 한 장을 누르면 뷰어, 'n장 모두 보기'는 묶음 화면(`#gallery/<묶음 key>`, 뒤로 가기로 복귀), 바깥·Esc는 닫기. 고르는 중이면 누름은 묶음 전체 고르기.
- GAL-002 휴지통·영구 삭제:
  - `DELETE /api/assets/:id` 또는 `POST /api/assets/trash`는 즉시 지우지 않고 휴지통(`location=trash`)으로 옮긴다.
  - `POST /api/assets/:id/restoration` 또는 `POST /api/assets/restorations`로 라이브러리로 복구한다.
  - 휴지통 항목은 30일(`TRASH_RETENTION_DAYS`) 경과 시 또는 `POST /api/assets/purges`·`empty-trash` 호출 시 실제 파일까지 영구 삭제한다.
  - 부모 영구 삭제 시 자식 편집본은 남고 `sourceId`만 `NULL`로 비워진다. 영구 삭제 확인 시 `POST /api/assets/children`으로 영향받는 편집본 수를 조회해 경고한다.
- 검증: `gal_001_*`, `gal_002_*`, `gal_003_*`. 안전 이동(중단 복구·쓰기 실패 되돌리기) 사례는 `GAL-002.feature`.
